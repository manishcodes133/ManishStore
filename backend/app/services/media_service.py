"""Product image uploads.

Every upload is decoded and re-encoded as WebP. Only real JPEG, PNG, WebP or GIF images get through (SVG,
which can carry scripts, is refused), metadata such as GPS location is stripped, and the stored file is
always our own encoding under a random name.
"""

import io
import secrets
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings
from app.core.errors import AppError, UnprocessableError
from app.schemas.admin import UploadOut

ACCEPTED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF"}
MAX_PIXELS = 40_000_000  # refuse decompression bombs before decoding
MAX_EDGE = 2000  # longest side after resizing
PRODUCTS_DIR = "products"


class PayloadTooLargeError(AppError):
    status_code = 413
    code = "file_too_large"


def media_root() -> Path:
    return Path(get_settings().media_dir).resolve()


def save_product_image(data: bytes) -> UploadOut:
    settings = get_settings()
    if len(data) > settings.max_upload_bytes:
        raise PayloadTooLargeError(f"Images can be at most {settings.max_upload_bytes // (1024 * 1024)} MB.")
    if not data:
        raise UnprocessableError("The file is empty.", code="file_empty")
    try:
        with Image.open(io.BytesIO(data)) as probe:
            if probe.format not in ACCEPTED_FORMATS:
                raise UnprocessableError("Upload a JPEG, PNG, WebP or GIF image.", code="file_type_invalid")
            if probe.width * probe.height > MAX_PIXELS:
                raise UnprocessableError("This image has too many pixels. Use one under 40 megapixels.", code="image_too_large")
            probe.verify()  # structural check; the image must be reopened afterwards
        with Image.open(io.BytesIO(data)) as source:
            image = ImageOps.exif_transpose(source)  # honour camera rotation, then drop EXIF
            image.thumbnail((MAX_EDGE, MAX_EDGE))
            image = image.convert("RGBA" if image.mode in ("RGBA", "LA", "P") else "RGB")
    except UnprocessableError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise UnprocessableError("This file isn't an image we can read.", code="file_type_invalid") from exc

    name = f"{secrets.token_hex(12)}.webp"
    folder = media_root() / PRODUCTS_DIR
    folder.mkdir(parents=True, exist_ok=True)
    image.save(folder / name, format="WEBP", quality=85, method=4)
    url = f"{settings.media_base_url.rstrip('/')}/{PRODUCTS_DIR}/{name}"
    return UploadOut(url=url, width=image.width, height=image.height)
