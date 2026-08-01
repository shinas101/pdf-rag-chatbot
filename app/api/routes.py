import os
import json
import asyncio
from typing import List, Optional
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel

from langchain_google_genai import GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI
from langchain_community.vectorstores import FAISS
from langchain_core.prompts import PromptTemplate
from langchain_core.output_parsers import StrOutputParser

from app.config import FIGURES_DIR, UPLOAD_DIR, PAGE_IMAGES_DIR, FAISS_INDEX_DIR, clear_all_storage
from app.core.rag_pipeline import (
    extract_pdf_documents_and_figures,
    get_text_chunks,
    get_vectorstore,
    format_context_with_figures,
    generate_document_summary,
    generate_document_faqs
)

router = APIRouter()

# Global state for session convenience
current_vectorstore = None
current_pdf_paths = []
current_documents = []


class QueryRequest(BaseModel):
    question: str
    api_key: str
    pdf_paths: Optional[List[str]] = None
    temperature: Optional[float] = 0.3
    top_k: Optional[int] = 4
    model_name: Optional[str] = "gemini-2.5-flash"


class SummarizeRequest(BaseModel):
    api_key: str
    model_name: Optional[str] = "gemini-2.5-flash"


@router.get("/health")
def health_check():
    return {
        "status": "online",
        "figures_extracted": len(os.listdir(FIGURES_DIR)) if os.path.exists(FIGURES_DIR) else 0,
        "pages_rendered": len(os.listdir(PAGE_IMAGES_DIR)) if os.path.exists(PAGE_IMAGES_DIR) else 0
    }


@router.post("/clear-storage")
def clear_storage_endpoint():
    """Purges all uploaded PDFs, figures, page images, and vector indices from disk."""
    global current_vectorstore, current_pdf_paths, current_documents
    clear_all_storage()
    current_vectorstore = None
    current_pdf_paths = []
    current_documents = []
    return {"status": "success", "message": "All temporary storage files purged."}


@router.post("/summarize")
def summarize_document(req: SummarizeRequest):
    """Generates an executive summary of the currently loaded document."""
    global current_documents
    if not current_documents:
        raise HTTPException(status_code=400, detail="No document uploaded to summarize.")
    summary = generate_document_summary(current_documents, req.api_key, model_name=req.model_name or "gemini-2.5-flash")
    return {"summary": summary}


@router.post("/generate-faqs")
def generate_faqs_document(req: SummarizeRequest):
    """Generates top 5 key FAQs from the currently loaded document."""
    global current_documents
    if not current_documents:
        raise HTTPException(status_code=400, detail="No document uploaded to generate FAQs.")
    faqs = generate_document_faqs(current_documents, req.api_key, model_name=req.model_name or "gemini-2.5-flash")
    return {"faqs": faqs}


@router.get("/figures")
def list_figures():
    """Returns list of all extracted figure image URLs."""
    if not os.path.exists(FIGURES_DIR):
        return {"figures": []}
    files = [f for f in os.listdir(FIGURES_DIR) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.webp'))]
    figures = [{"filename": f, "url": f"/figures/{f}"} for f in files]
    return {"figures": figures}


@router.get("/document-pages")
def list_document_pages():
    """Returns detailed information for each document page."""
    global current_documents
    pages_data = []
    for doc in current_documents:
        meta = doc.metadata
        page_img = meta.get("page_image", "")
        img_url = f"/page_images/{os.path.basename(page_img)}" if page_img and os.path.exists(page_img) else ""

        fig_urls = []
        for fig in meta.get("figures", []):
            fname = os.path.basename(fig)
            fig_urls.append(f"/figures/{fname}")

        pages_data.append({
            "doc_name": meta.get("doc_name", "Document"),
            "page": meta.get("page", 1),
            "text": doc.page_content,
            "page_image_url": img_url,
            "is_scanned": meta.get("is_scanned", False),
            "ocr_applied": meta.get("ocr_applied", False),
            "ocr_engine": meta.get("ocr_engine", "none"),
            "figures": fig_urls
        })
    return {"pages": pages_data}


@router.post("/upload")
async def upload_pdfs(
    files: List[UploadFile] = File(...),
    api_key: str = Form(...),
    ocr_mode: str = Form("auto"),
    chunk_size: int = Form(1000),
    chunk_overlap: int = Form(200)
):
    """
    Handles PDF file uploads, performs text & figure extraction + OCR, and indexes FAISS vectorstore.
    Auto-purges previous non-permanent files.
    """
    global current_vectorstore, current_pdf_paths, current_documents

    if not files:
        raise HTTPException(status_code=400, detail="No PDF files uploaded.")

    # Ephemeral storage policy: Auto-purge previous session files before indexing new upload
    clear_all_storage()

    saved_paths = []
    for file in files:
        file_path = os.path.join(UPLOAD_DIR, file.filename)
        with open(file_path, "wb") as f:
            content = await file.read()
            f.write(content)
        saved_paths.append(file_path)


    try:
        documents = extract_pdf_documents_and_figures(
            saved_paths,
            output_dir=FIGURES_DIR,
            page_images_dir=PAGE_IMAGES_DIR,
            ocr_mode=ocr_mode,
            api_key=api_key
        )
        if not documents:
            raise HTTPException(status_code=400, detail="Could not extract text or figures from PDF files.")

        chunks = get_text_chunks(documents, "Google AI", chunk_size=chunk_size, chunk_overlap=chunk_overlap)
        vectorstore = get_vectorstore(chunks, "Google AI", api_key, index_path=FAISS_INDEX_DIR)

        current_vectorstore = vectorstore
        current_pdf_paths = saved_paths
        current_documents = documents

        all_figures = []
        scanned_count = 0
        ocr_count = 0

        for doc in documents:
            meta = doc.metadata
            if meta.get("is_scanned"):
                scanned_count += 1
            if meta.get("ocr_applied"):
                ocr_count += 1

            for fig in meta.get("figures", []):
                fname = os.path.basename(fig)
                all_figures.append({
                    "page": meta.get("page"),
                    "filename": fname,
                    "url": f"/figures/{fname}"
                })

        return {
            "status": "success",
            "message": f"Successfully processed {len(saved_paths)} PDF(s).",
            "pages_processed": len(documents),
            "scanned_pages_count": scanned_count,
            "ocr_applied_count": ocr_count,
            "chunks_indexed": len(chunks),
            "pdf_paths": saved_paths,
            "figures": all_figures
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error indexing PDFs: {str(e)}")


@router.post("/query-stream")
async def query_stream(req: QueryRequest):
    """
    Streams AI answer tokens in real-time with retrieved figure metadata using SSE.
    Supports dynamic Temperature, Top-K, and Model selection.
    """
    global current_vectorstore, current_pdf_paths

    question = req.question.strip()
    api_key = req.api_key.strip()
    pdf_paths = req.pdf_paths or current_pdf_paths
    temp = req.temperature if req.temperature is not None else 0.3
    top_k = req.top_k or 4
    model_name = req.model_name or "gemini-2.5-flash"

    if not question or not api_key:
        raise HTTPException(status_code=400, detail="Question and API Key are required.")

    if not current_vectorstore and pdf_paths:
        try:
            docs = extract_pdf_documents_and_figures(pdf_paths, output_dir=FIGURES_DIR, page_images_dir=PAGE_IMAGES_DIR, api_key=api_key)
            chunks = get_text_chunks(docs, "Google AI")
            current_vectorstore = get_vectorstore(chunks, "Google AI", api_key, index_path=FAISS_INDEX_DIR)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to process PDFs: {str(e)}")

    if not current_vectorstore:
        raise HTTPException(status_code=400, detail="No document vectorstore available. Please upload a PDF first.")

    try:
        embeddings = GoogleGenerativeAIEmbeddings(model="models/gemini-embedding-001", google_api_key=api_key)
        new_db = FAISS.load_local(FAISS_INDEX_DIR, embeddings, allow_dangerous_deserialization=True)
        docs = new_db.similarity_search(question, k=top_k)

        context_text, retrieved_figures = format_context_with_figures(docs)

        figure_items = []
        for fig_path in retrieved_figures:
            fname = os.path.basename(fig_path)
            figure_items.append({
                "filename": fname,
                "url": f"/figures/{fname}"
            })

        prompt_template = """
System: You are PDFChatbot AI, a helpful, precise document intelligence assistant. Answer the user's question accurately using ONLY the provided context from PDF documents.

Rules:
- If the answer cannot be found in the context, state clearly: "I cannot find the answer in the provided documents."
- Reference specific page numbers (e.g. `(Page 2)`) when citing facts.
- FIGURES & DIAGRAMS INCLUSION:
  - If any figures or diagrams are available in the context (e.g. `[Figure available: /figures/filename.ext]`), include them in your answer using Markdown syntax: `![Figure Description](/figures/filename.ext)`.
  - Briefly explain what each figure shows in relation to the query.

Context:
{context}

User Question:
{question}

Answer:
"""
        model = ChatGoogleGenerativeAI(model=model_name, temperature=temp, google_api_key=api_key)
        prompt = PromptTemplate(template=prompt_template, input_variables=["context", "question"])
        chain = prompt | model | StrOutputParser()

        async def generate_events():
            meta_event = {
                "type": "metadata",
                "figures": figure_items
            }
            yield f"data: {json.dumps(meta_event)}\n\n"
            await asyncio.sleep(0.01)

            async for chunk in chain.astream({"context": context_text, "question": question}):
                event_data = {
                    "type": "token",
                    "content": chunk
                }
                yield f"data: {json.dumps(event_data)}\n\n"

            done_event = {"type": "done"}
            yield f"data: {json.dumps(done_event)}\n\n"

        return StreamingResponse(generate_events(), media_type="text/event-stream")

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating answer stream: {str(e)}")
