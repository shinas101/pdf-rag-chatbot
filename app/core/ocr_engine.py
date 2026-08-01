import io
import base64
from PIL import Image
from langchain_google_genai import ChatGoogleGenerativeAI

try:
    import pytesseract
    PYTESSERACT_AVAILABLE = True
except ImportError:
    PYTESSERACT_AVAILABLE = False


def perform_tesseract_ocr(pil_image):
    """Attempt local Tesseract OCR on a PIL image."""
    if not PYTESSERACT_AVAILABLE:
        return ""
    try:
        text = pytesseract.image_to_string(pil_image).strip()
        return text
    except Exception as e:
        return ""


def perform_gemini_vision_ocr(pil_image, api_key):
    """Extract text from a scanned page image using Gemini 2.5 Flash Vision capabilities."""
    if not api_key:
        return ""
    try:
        buffered = io.BytesIO()
        pil_image.save(buffered, format="PNG")
        img_base64 = base64.b64encode(buffered.getvalue()).decode("utf-8")

        llm = ChatGoogleGenerativeAI(
            model="gemini-2.5-flash",
            temperature=0.0,
            google_api_key=api_key
        )
        msg = llm.invoke([
            {
                "type": "text",
                "text": "Extract all readable text from this scanned PDF page image cleanly and accurately. Output ONLY the extracted text without any preamble."
            },
            {
                "type": "image_url",
                "url": f"data:image/png;base64,{img_base64}"
            }
        ])
        content = msg.content if hasattr(msg, "content") else str(msg)
        return content.strip()
    except Exception as e:
        print(f"Gemini Vision OCR Error: {e}")
        return ""
