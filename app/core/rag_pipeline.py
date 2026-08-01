import os
import io
import re
from datetime import datetime
from PIL import Image

try:
    import fitz  # PyMuPDF
    FITZ_AVAILABLE = True
except ImportError:
    FITZ_AVAILABLE = False

from PyPDF2 import PdfReader
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_google_genai import ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings
from langchain_community.vectorstores import FAISS
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import PromptTemplate

from app.core.pdf_processor import save_pdf_page_image, extract_figures_from_page
from app.core.ocr_engine import perform_tesseract_ocr, perform_gemini_vision_ocr
from app.config import FIGURES_DIR, PAGE_IMAGES_DIR, FAISS_INDEX_DIR


def extract_pdf_documents_and_figures(
    pdf_paths,
    output_dir=FIGURES_DIR,
    page_images_dir=PAGE_IMAGES_DIR,
    ocr_mode="auto",
    api_key=None
):
    """
    Extracts text, page images, and figures/diagrams from PDF files.
    Supports multi-tiered OCR (Tesseract + Gemini Vision OCR) for scanned image PDFs.
    """
    os.makedirs(output_dir, exist_ok=True)
    os.makedirs(page_images_dir, exist_ok=True)
    documents = []

    for pdf_path in pdf_paths:
        if not os.path.exists(pdf_path):
            print(f"Warning: File not found: {pdf_path}")
            continue

        doc_basename = os.path.splitext(os.path.basename(pdf_path))[0]
        doc_name_clean = re.sub(r'[^a-zA-Z0-9_-]', '_', doc_basename)

        if FITZ_AVAILABLE:
            try:
                pdf_document = fitz.open(pdf_path)
                for page_idx in range(len(pdf_document)):
                    page = pdf_document[page_idx]
                    page_num = page_idx + 1
                    page_text = page.get_text("text") or ""

                    # Render page preview image
                    page_img_path, pil_img = save_pdf_page_image(page, doc_name_clean, page_num, page_images_dir)

                    # Extract figures on this page
                    saved_figures = extract_figures_from_page(pdf_document, page, page_num, doc_name_clean, output_dir)

                    # Scanned PDF OCR processing logic
                    is_scanned = (len(page_text.strip()) < 40)
                    ocr_applied = False
                    ocr_engine = "none"

                    if (ocr_mode == "force") or (ocr_mode == "auto" and is_scanned):
                        if pil_img is None and os.path.exists(page_img_path):
                            pil_img = Image.open(page_img_path)

                        if pil_img is not None:
                            ocr_text = perform_tesseract_ocr(pil_img)
                            if ocr_text and len(ocr_text.strip()) >= 40:
                                page_text = ocr_text
                                ocr_applied = True
                                ocr_engine = "tesseract"
                            elif api_key:
                                vision_text = perform_gemini_vision_ocr(pil_img, api_key)
                                if vision_text and len(vision_text.strip()) > 0:
                                    page_text = vision_text
                                    ocr_applied = True
                                    ocr_engine = "gemini_vision"

                    if not page_text.strip():
                        page_text = f"[Page {page_num} of {doc_basename} - Contains figures: {', '.join([os.path.basename(f) for f in saved_figures])}]"

                    documents.append(Document(
                        page_content=page_text,
                        metadata={
                            "source": pdf_path,
                            "doc_name": doc_basename,
                            "page": page_num,
                            "figures": saved_figures,
                            "page_image": page_img_path,
                            "is_scanned": is_scanned,
                            "ocr_applied": ocr_applied,
                            "ocr_engine": ocr_engine
                        }
                    ))
                pdf_document.close()
                continue
            except Exception as e:
                print(f"PyMuPDF error reading {pdf_path}: {e}. Falling back to PyPDF2...")

        # Fallback to PyPDF2
        try:
            pdf_reader = PdfReader(pdf_path)
            for page_idx, page in enumerate(pdf_reader.pages):
                page_num = page_idx + 1
                extracted = page.extract_text() or ""

                saved_figures = []
                if hasattr(page, "images"):
                    try:
                        for img_idx, img in enumerate(page.images):
                            image_ext = os.path.splitext(img.name)[1].lstrip('.') or "png"
                            figure_filename = f"{doc_name_clean}_p{page_num}_fig{img_idx + 1}.{image_ext}"
                            figure_path = os.path.join(output_dir, figure_filename)
                            with open(figure_path, "wb") as f:
                                f.write(img.data)
                            saved_figures.append(figure_path)
                    except Exception as img_err:
                        print(f"Error extracting PyPDF2 image on page {page_num}: {img_err}")

                is_scanned = (len(extracted.strip()) < 40)
                if not extracted.strip():
                    extracted = f"[Page {page_num} of {doc_basename} - Contains figures: {', '.join([os.path.basename(f) for f in saved_figures])}]"

                documents.append(Document(
                    page_content=extracted,
                    metadata={
                        "source": pdf_path,
                        "doc_name": doc_basename,
                        "page": page_num,
                        "figures": saved_figures,
                        "page_image": "",
                        "is_scanned": is_scanned,
                        "ocr_applied": False,
                        "ocr_engine": "none"
                    }
                ))
        except Exception as e:
            print(f"PyPDF2 error reading {pdf_path}: {e}")

    return documents


def get_text_chunks(documents, model_name="Google AI", chunk_size=1000, chunk_overlap=200):
    """Splits Documents into smaller text chunks while retaining metadata."""
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        length_function=len
    )

    chunks = text_splitter.split_documents(documents)
    return chunks


def get_vectorstore(text_chunks, model_name="Google AI", api_key=None, index_path=FAISS_INDEX_DIR):
    """Creates and saves FAISS vectorstore from Document chunks."""
    if not text_chunks:
        raise ValueError("No text chunks found to create vectorstore. Check PDF files.")

    embeddings = GoogleGenerativeAIEmbeddings(
        model="models/gemini-embedding-001",
        google_api_key=api_key
    )

    vectorstore = FAISS.from_documents(documents=text_chunks, embedding=embeddings)
    vectorstore.save_local(index_path)
    return vectorstore


def format_context_with_figures(docs):
    """Formats retrieved document chunks into LLM prompt context."""
    context_blocks = []
    associated_figures = []

    for idx, doc in enumerate(docs):
        page_num = doc.metadata.get("page", "Unknown")
        doc_name = doc.metadata.get("doc_name", "Document")
        figures = doc.metadata.get("figures", [])

        block_text = f"--- Document: {doc_name} (Page {page_num}) ---\n{doc.page_content}"

        if figures:
            block_text += "\n\nFigures on this page:\n"
            for fig in figures:
                fname = os.path.basename(fig)
                fig_url = f"/figures/{fname}"
                block_text += f"  - [Figure available: {fig_url}]\n"
                if fig_url not in associated_figures and fig not in associated_figures:
                    associated_figures.append(fig)

        context_blocks.append(block_text)

    full_context = "\n\n".join(context_blocks)
    return full_context, associated_figures


def generate_document_summary(documents, api_key, model_name="gemini-2.5-flash"):
    """Generates a structured executive summary of the entire document set."""
    if not documents:
        return "No document text available to summarize."

    sample_text = "\n\n".join([f"--- Page {d.metadata.get('page', 1)} ---\n{d.page_content[:1200]}" for d.index, d in enumerate(documents[:10])])

    prompt = PromptTemplate(
        template="""You are an expert technical document analyst. Create a high-level, well-structured Executive Summary of the following document content.
Include:
1. **Overview & Objective**
2. **Key Concepts & Findings**
3. **Important Tables / Data Figures Mentioned**

Document Text:
{text}

Executive Summary:""",
        input_variables=["text"]
    )

    llm = ChatGoogleGenerativeAI(
        model=model_name,
        google_api_key=api_key,
        temperature=0.2
    )

    chain = prompt | llm | StrOutputParser()
    return chain.invoke({"text": sample_text})


def generate_document_faqs(documents, api_key, model_name="gemini-2.5-flash"):
    """Generates top 5 frequently asked questions and answers based on document content."""
    if not documents:
        return "No document text available to generate FAQs."

    sample_text = "\n\n".join([f"--- Page {d.metadata.get('page', 1)} ---\n{d.page_content[:1000]}" for d in documents[:8]])

    prompt = PromptTemplate(
        template="""You are an AI assistant. Based on the following document text, generate 5 key Questions and Answers (FAQs) that a user would likely ask about this document. Format as clean Markdown.

Document Text:
{text}

Top 5 Document FAQs:""",
        input_variables=["text"]
    )

    llm = ChatGoogleGenerativeAI(
        model=model_name,
        google_api_key=api_key,
        temperature=0.3
    )

    chain = prompt | llm | StrOutputParser()
    return chain.invoke({"text": sample_text})

