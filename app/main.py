import os
import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from app.config import FIGURES_DIR, PAGE_IMAGES_DIR, STATIC_DIR, clear_all_storage
from app.api.routes import router as api_router

app = FastAPI(title="NEXUS PDF RAG & OCR Bot API", version="3.0")

@app.on_event("startup")
def startup_event():
    """Purge temporary storage on server startup."""
    clear_all_storage()

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Mount static asset routes
app.mount("/figures", StaticFiles(directory=FIGURES_DIR), name="figures")
app.mount("/page_images", StaticFiles(directory=PAGE_IMAGES_DIR), name="page_images")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Include API routes under /api
app.include_router(api_router, prefix="/api")

# Serve root index.html and root static assets for backward compatibility
@app.get("/")
def serve_index():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))

@app.get("/styles.css")
def serve_css():
    return FileResponse(os.path.join(STATIC_DIR, "css", "styles.css"))

@app.get("/frontend.js")
def serve_js():
    return FileResponse(os.path.join(STATIC_DIR, "js", "app.js"))


if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
