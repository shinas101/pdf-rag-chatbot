import os
import sys
import pandas as pd

from app.core.rag_pipeline import (
    extract_pdf_documents_and_figures,
    get_text_chunks,
    get_vectorstore,
    format_context_with_figures
)
from app.core.ocr_engine import perform_tesseract_ocr, perform_gemini_vision_ocr

try:
    import streamlit as st
    STREAMLIT_AVAILABLE = True
except ImportError:
    STREAMLIT_AVAILABLE = False


def main():
    print("--- PDFChatbot RAG System ---")
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        api_key = input("Enter your Gemini API Key: ").strip()

    pdf_input = input("Enter PDF file path: ").strip()
    if pdf_input and os.path.exists(pdf_input):
        print(f"Processing PDF: {pdf_input}")
        docs = extract_pdf_documents_and_figures([pdf_input], api_key=api_key)
        chunks = get_text_chunks(docs, "Google AI")
        vectorstore = get_vectorstore(chunks, "Google AI", api_key=api_key)
        print(f"Successfully processed {len(docs)} page(s) and indexed {len(chunks)} chunk(s).")


if __name__ == "__main__":
    main()