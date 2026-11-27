from datetime import datetime
from io import BytesIO
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF
from .config import settings


def _register_fonts():
    candidates = [
        (Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"), Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")),
        (Path("C:/Windows/Fonts/arial.ttf"), Path("C:/Windows/Fonts/arialbd.ttf")),
    ]
    for regular, bold in candidates:
        if regular.exists() and bold.exists():
            if "Vatrushka" not in pdfmetrics.getRegisteredFontNames():
                pdfmetrics.registerFont(TTFont("Vatrushka", str(regular)))
                pdfmetrics.registerFont(TTFont("Vatrushka-Bold", str(bold)))
            return "Vatrushka", "Vatrushka-Bold"
    raise RuntimeError("Не найден шрифт с поддержкой кириллицы для PDF")


def certificate_pdf(*, recipient: str, course_title: str, certificate_number: str, verification_code: str, issued_at: datetime) -> bytes:
    regular, bold = _register_fonts()
    buffer = BytesIO()
    width, height = landscape(A4)
    page = canvas.Canvas(buffer, pagesize=(width, height), pageCompression=1)
    page.setTitle(f"Сертификат {certificate_number}")
    page.setAuthor("Official Vatrushka")

    page.setFillColor(colors.HexColor("#FBFBF7"))
    page.rect(0, 0, width, height, fill=1, stroke=0)
    page.setStrokeColor(colors.HexColor("#344633"))
    page.setLineWidth(2)
    page.roundRect(24, 24, width - 48, height - 48, 12, fill=0, stroke=1)
    page.setStrokeColor(colors.HexColor("#B4C66C"))
    page.setLineWidth(0.8)
    page.roundRect(33, 33, width - 66, height - 66, 9, fill=0, stroke=1)

    page.setFillColor(colors.HexColor("#71854D"))
    page.setFont(bold, 12)
    page.drawCentredString(width / 2, height - 84, "OFFICIAL VATRUSHKA")
    page.setFillColor(colors.HexColor("#28372A"))
    page.setFont(bold, 30)
    page.drawCentredString(width / 2, height - 132, "СЕРТИФИКАТ")
    page.setFillColor(colors.HexColor("#777C70"))
    page.setFont(regular, 13)
    page.drawCentredString(width / 2, height - 159, "об успешном завершении курса")

    page.setFillColor(colors.HexColor("#A5B866"))
    page.setFont(regular, 11)
    page.drawCentredString(width / 2, height - 204, "Настоящий сертификат выдан")
    page.setFillColor(colors.HexColor("#27372A"))
    page.setFont(bold, 25)
    page.drawCentredString(width / 2, height - 239, recipient)
    page.setStrokeColor(colors.HexColor("#D7DDC8"))
    page.line(width * 0.28, height - 251, width * 0.72, height - 251)

    page.setFillColor(colors.HexColor("#777C70"))
    page.setFont(regular, 12)
    page.drawCentredString(width / 2, height - 283, "за освоение образовательной программы")
    page.setFillColor(colors.HexColor("#45583A"))
    page.setFont(bold, 19)
    course_text = course_title if len(course_title) <= 68 else course_title[:65] + "…"
    page.drawCentredString(width / 2, height - 315, course_text)

    page.setFillColor(colors.HexColor("#777C70"))
    page.setFont(regular, 10)
    page.drawCentredString(width / 2, 91, f"Дата выдачи: {issued_at.strftime('%d.%m.%Y')}")
    page.drawCentredString(width / 2, 72, f"Номер сертификата: {certificate_number}")
    page.setFillColor(colors.HexColor("#71854D"))
    page.drawCentredString(width / 2, 54, "Подлинность можно проверить по QR-коду или на сайте Official Vatrushka")

    verify_url = f"{settings.public_app_url.rstrip('/')}/?verify={verification_code}"
    qr = QrCodeWidget(verify_url)
    x1, y1, x2, y2 = qr.getBounds()
    qr_size = 66
    drawing = Drawing(qr_size, qr_size, transform=[qr_size / (x2 - x1), 0, 0, qr_size / (y2 - y1), 0, 0])
    drawing.add(qr)
    renderPDF.draw(drawing, page, width - qr_size - 54, 49)

    page.showPage()
    page.save()
    return buffer.getvalue()
