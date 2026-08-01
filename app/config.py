import os

# Base Directory
BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

# Storage Directories
STORAGE_DIR = os.path.join(BASE_DIR, "storage")
UPLOAD_DIR = os.path.join(STORAGE_DIR, "uploads")
FIGURES_DIR = os.path.join(STORAGE_DIR, "figures")
PAGE_IMAGES_DIR = os.path.join(STORAGE_DIR, "page_images")
FAISS_INDEX_DIR = os.path.join(STORAGE_DIR, "faiss_index")

# Static Directory
STATIC_DIR = os.path.join(BASE_DIR, "static")

# Ensure all storage directories exist
for directory in [STORAGE_DIR, UPLOAD_DIR, FIGURES_DIR, PAGE_IMAGES_DIR, FAISS_INDEX_DIR]:
    os.makedirs(directory, exist_ok=True)


def clear_all_storage():
    """Purges all files from temporary storage directories to prevent permanent retention."""
    import shutil
    for directory in [UPLOAD_DIR, FIGURES_DIR, PAGE_IMAGES_DIR, FAISS_INDEX_DIR]:
        if os.path.exists(directory):
            for item in os.listdir(directory):
                item_path = os.path.join(directory, item)
                try:
                    if os.path.isfile(item_path) or os.path.islink(item_path):
                        os.unlink(item_path)
                    elif os.path.isdir(item_path):
                        shutil.rmtree(item_path)
                except Exception as e:
                    print(f"Error removing temporary file {item_path}: {e}")

