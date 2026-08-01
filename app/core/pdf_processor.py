import os
import io
import re
from PIL import Image

try:
    import fitz  # PyMuPDF
    FITZ_AVAILABLE = True
except ImportError:
    FITZ_AVAILABLE = False

from PyPDF2 import PdfReader


def save_pdf_page_image(page, doc_name_clean, page_num, output_dir="storage/page_images"):
    """Renders a PDF page to a PNG image for previewing and OCR."""
    os.makedirs(output_dir, exist_ok=True)
    page_filename = f"{doc_name_clean}_p{page_num}.png"
    page_path = os.path.join(output_dir, page_filename)

    pil_img = None
    if FITZ_AVAILABLE and hasattr(page, "get_pixmap"):
        try:
            pix = page.get_pixmap(dpi=150)
            pix.save(page_path)
            with Image.open(page_path) as img:
                pil_img = img.copy()
        except Exception as e:
            print(f"Error rendering page pixmap: {e}")
    return page_path, pil_img


def extract_figures_from_page(pdf_document, page, page_num, doc_name_clean, output_dir):
    """Extracts embedded figure images from a PDF page."""
    os.makedirs(output_dir, exist_ok=True)
    saved_figures = []
    
    if FITZ_AVAILABLE and hasattr(page, "get_images"):
        image_list = page.get_images(full=True)
        for img_idx, img_info in enumerate(image_list):
            xref = img_info[0]
            base_image = pdf_document.extract_image(xref)
            image_bytes = base_image.get("image")
            image_ext = base_image.get("ext", "png")

            if not image_bytes:
                continue

            try:
                img = Image.open(io.BytesIO(image_bytes))
                width, height = img.size
                if width < 60 or height < 60:
                    continue
            except Exception:
                pass

            figure_filename = f"{doc_name_clean}_p{page_num}_fig{img_idx + 1}.{image_ext}"
            figure_path = os.path.join(output_dir, figure_filename)

            with open(figure_path, "wb") as f:
                f.write(image_bytes)

            saved_figures.append(figure_path)

    return saved_figures
