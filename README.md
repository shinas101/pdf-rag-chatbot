# PDFChatbot — Multimodal PDF RAG & Vision OCR Assistant 📄🖼️🤖

[![Python 3.10+](https://img.shields.io/badge/python-3.10+-blue.svg)](https://www.python.org/downloads/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-009688.svg)](https://fastapi.tiangolo.com/)
[![LangChain](https://img.shields.io/badge/LangChain-0.1.0+-green.svg)](https://www.langchain.com/)
[![Gemini 2.5 Flash](https://img.shields.io/badge/Google%20AI-Gemini%202.5%20Flash-purple.svg)](https://ai.google.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**PDFChatbot** is an advanced, production-grade **Retrieval-Augmented Generation (RAG)** system designed to query both **digital** and **scanned (image-based)** PDF documents. It extracts embedded diagrams, figures, and text tables, performs high-accuracy OCR on scanned pages, and streams answers token-by-token with interactive figure embeds and voice synthesis support.


🔗 **GitHub Repository**: [https://github.com/shinas101/pdf-rag-chatbot.git](https://github.com/shinas101/pdf-rag-chatbot.git)

---

## 🖼️ Application Interface Preview

![PDFChatbot UI Preview](assets/app_preview.png)

---


## ✨ Key Features

- 📄 **Multimodal PDF Processing**: Extracts text, page images, and embedded figures/diagrams using `PyMuPDF` (fitz) and `PyPDF2`.
- 🤖 **2-Tier Hybrid OCR Engine**:
  - **Tier 1 (Local Tesseract)**: Fast local OCR via `pytesseract`.
  - **Tier 2 (Gemini 2.5 Flash Vision OCR)**: Renders scanned pages as images and uses Gemini 2.5 Flash multimodal vision capabilities to transcribe noisy scanned PDFs without needing local C++ binary installations.
- ✨ **Document Intelligence Actions**:
  - **Auto Executive Summarizer (`POST /api/summarize`)**: One-click structured executive summary generation for uploaded PDF documents.
  - **Document FAQ Generator (`POST /api/generate-faqs`)**: One-click creation of top 5 relevant document questions and answers.
- 🎛️ **Dynamic RAG Settings**: Customize Temperature, Top-K Retrieval (`k=2..8`), Model selection (`Gemini 2.5 Flash / Pro`), Chunk Size, and Overlap.
- ⚡ **Real-Time Token Streaming**: Streams AI responses in real-time via Server-Sent Events (SSE) with live markdown rendering and interactive page citation badges (`(Page X)`).
- 🎤 **Voice Search & Speech Synthesis**: Integrated Web Speech API for voice queries (Speech-To-Text) and AI answer read-aloud (Text-To-Speech).
- 💾 **LocalStorage Session Persistence**: Chat logs persist across page refreshes in browser `localStorage`.
- 📄 **PDF Document & OCR Inspector**: Side-by-side page renderer and text inspector allowing users to audit raw extracted vs. OCR-processed text page-by-page.
- 🖼️ **HD Figure Lightbox & Inspector**: High-definition image previewer with pan, zoom, and download tools for extracted diagrams.
- 🔒 **Ephemeral Privacy & Auto-Purge Storage**: Automatically purges temporary PDFs, page images, figures, and FAISS indices on new uploads, app startup, or when the user clicks **Clear**.
- 🎨 **Human-Crafted Responsive UI**: Built with `Plus Jakarta Sans`, `JetBrains Mono`, Tailwind CSS glassmorphism, shimmer loading skeletons, and a collapsible mobile sidebar drawer.
- 💾 **Export Utilities**: One-click export of chat transcripts to Markdown (`.md`) or JSON (`.json`).


---

## 🛠️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Backend Framework** | [FastAPI](https://fastapi.tiangolo.com/) + Uvicorn |
| **LLM & Embeddings** | [Google Gemini 2.5 Flash](https://ai.google.dev/) + `models/gemini-embedding-001` |
| **Orchestration & Vectorstore** | [LangChain](https://www.langchain.com/) + [FAISS Vector Database](https://github.com/facebookresearch/faiss) |
| **PDF & Image Extraction** | [PyMuPDF (fitz)](https://pymupdf.readthedocs.io/), PyPDF2, Pillow (PIL) |
| **OCR Engines** | `pytesseract` + Gemini 2.5 Flash Multimodal Vision API |
| **Frontend UI** | HTML5, Tailwind CSS, JavaScript (ES6+), Lucide Icons, Marked.js |

---

## 🏗️ System Architecture

![PDFChatbot System Architecture](assets/architecture_diagram.png)

---

## 📁 Repository Structure


```
pdf-rag-chatbot/
├── app/                      # Main Python application package
│   ├── __init__.py
│   ├── main.py               # FastAPI entrypoint, CORS & static route mounts
│   ├── config.py             # Storage paths, env configuration & auto-purge utilities
│   ├── core/                 # Core processing modules
│   │   ├── pdf_processor.py  # Page text, pixmap & figure extraction
│   │   ├── ocr_engine.py     # Tesseract & Gemini Vision OCR pipeline
│   │   └── rag_pipeline.py   # LangChain text splitting, FAISS index & streaming RAG
│   └── api/                  # FastAPI API endpoints
│       └── routes.py         # Routes (/api/upload, /api/query-stream, /api/clear-storage)
├── static/                   # Web interface static assets
│   ├── index.html            # Human-designed responsive workspace HTML
│   ├── css/
│   │   └── styles.css        # Responsive CSS & micro-animations
│   └── js/
│       └── app.js            # Modular frontend controller
├── storage/                  # Temporary ephemeral storage (auto-purged)
│   ├── uploads/
│   ├── figures/
│   ├── page_images/
│   └── faiss_index/
├── server.py                 # Root execution script (python3 server.py)
├── app.py                    # Root CLI / Streamlit execution script
├── requirements.txt          # Python dependencies
├── README.md                 # Documentation
└── .env.example              # Environment variables template
```

---

## 🚀 Quick Start Guide

### 1. Clone the Repository
```bash
git clone https://github.com/shinas101/pdf-rag-chatbot.git
cd pdf-rag-chatbot
```

### 2. Set Up Virtual Environment
```bash
python3 -m venv venv
source venv/bin/activate        # On Linux/macOS
# or
venv\Scripts\activate           # On Windows
```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

### 4. Configure Environment Variables
Create a `.env` file from `.env.example`:
```bash
cp .env.example .env
```
Add your Google Gemini API Key in `.env` (or enter it directly in the web UI header):
```env
GEMINI_API_KEY=your_gemini_api_key_here
```

### 5. Launch the Web Application
```bash
python3 server.py
```
*or using Uvicorn directly:*
```bash
python3 -m uvicorn server:app --host 0.0.0.0 --port 8000 --reload
```

Open **[http://localhost:8000](http://localhost:8000)** in your web browser.

---

## 📡 API Endpoint Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/` | `GET` | Serves the web application frontend |
| `/api/health` | `GET` | Returns system status and storage metrics |
| `/api/upload` | `POST` | Uploads PDF files, runs OCR, extracts figures, and indexes FAISS vectorstore |
| `/api/query-stream` | `POST` | Streams SSE answer tokens with retrieved figure metadata |
| `/api/document-pages` | `GET` | Returns document page image previews, OCR text, and figures |
| `/api/figures` | `GET` | Returns list of extracted figure image URLs |
| `/api/clear-storage` | `POST` | Purges all temporary PDFs, figures, page images, and FAISS indices from disk |

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check out the [issues page](https://github.com/shinas101/pdf-rag-chatbot/issues).

---

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.
