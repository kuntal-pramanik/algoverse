
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    LongTable,
    TableStyle,
)


# ---------------------------------------------------------
# THEME
# ---------------------------------------------------------

NAVY = colors.HexColor("#142B45")
BLUE = colors.HexColor("#2878B5")
TEAL = colors.HexColor("#12A594")
LIGHT_BLUE = colors.HexColor("#EAF2F8")
LIGHT_GREY = colors.HexColor("#F4F6F8")
BORDER = colors.HexColor("#E1E6EB")
DARK = colors.HexColor("#263445")
MUTED = colors.HexColor("#718096")
WHITE = colors.white


# ---------------------------------------------------------
# HELPERS
# ---------------------------------------------------------

def safe(value):
    if value is None or value == "":
        return "N/A"

    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False)

    return str(value)


def para(value, style):
    return Paragraph(escape(safe(value)), style)


def get_components(data):
    return data.get("components", []) or []


def get_licenses(component):
    result = []

    for item in component.get("licenses", []) or []:
        license_data = item.get("license", {})
        expression = item.get("expression")

        if expression:
            result.append(expression)
        elif license_data:
            result.append(
                license_data.get("name")
                or license_data.get("id")
                or "Unknown"
            )

    return ", ".join(result) or "N/A"


def get_dependency_count(data):
    return len(data.get("dependencies", []) or [])


def get_component_rows(components):
    rows = []

    for component in components:
        rows.append([
            component.get("name", "N/A"),
            component.get("version", "N/A"),
            component.get("type", "N/A"),
            get_licenses(component),
            component.get("purl", "N/A"),
        ])

    return rows


def get_crypto_assets(data):
    assets = list(data.get("cryptoAssets", []) or [])

    # CycloneDX crypto properties may also be attached
    # to components in the BOM.
    for component in get_components(data):
        crypto = component.get("cryptoProperties")

        if crypto:
            assets.append({
                "name": component.get("name", "N/A"),
                "version": component.get("version", "N/A"),
                "type": component.get("type", "N/A"),
                "cryptoProperties": crypto,
            })

    return assets


def get_crypto_rows(assets):
    rows = []

    for asset in assets:
        crypto = asset.get("cryptoProperties", {}) or {}

        algorithm = crypto.get("algorithmProperties", {}) or {}
        protocol = crypto.get("protocolProperties", {}) or {}
        certificate = crypto.get("certificateProperties", {}) or {}
        material = (
            crypto.get("relatedCryptoMaterialProperties", {}) or {}
        )

        asset_type = crypto.get("assetType", "N/A")

        if isinstance(asset_type, dict):
            asset_type = asset_type.get("value", asset_type)

        algorithm_name = (
            algorithm.get("primitive")
            or algorithm.get("parameterSetIdentifier")
            or algorithm.get("curve")
            or algorithm.get("executionEnvironment")
            or "N/A"
        )

        protocol_name = (
            protocol.get("type")
            or protocol.get("version")
            or "N/A"
        )

        certificate_name = (
            certificate.get("subjectName")
            or certificate.get("issuerName")
            or certificate.get("certificateFormat")
            or "N/A"
        )

        material_name = (
            material.get("id")
            or material.get("type")
            or "N/A"
        )

        rows.append([
            asset.get("name", "N/A"),
            safe(asset_type),
            safe(algorithm_name),
            safe(protocol_name),
            safe(certificate_name),
            safe(material_name),
        ])

    return rows


# ---------------------------------------------------------
# STYLES
# ---------------------------------------------------------

def create_styles():
    styles = getSampleStyleSheet()

    styles.add(ParagraphStyle(
        name="ReportTitleCustom",
        fontName="Helvetica-Bold",
        fontSize=21,
        leading=24,
        textColor=WHITE,
        alignment=TA_LEFT,
    ))

    styles.add(ParagraphStyle(
        name="ReportSubtitleCustom",
        fontName="Helvetica",
        fontSize=8,
        leading=10,
        textColor=colors.HexColor("#C5D4E2"),
    ))

    styles.add(ParagraphStyle(
        name="SectionCustom",
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=13,
        textColor=NAVY,
        spaceBefore=5,
        spaceAfter=5,
    ))

    styles.add(ParagraphStyle(
        name="TableHeaderCustom",
        fontName="Helvetica-Bold",
        fontSize=7,
        leading=8,
        textColor=WHITE,
    ))

    styles.add(ParagraphStyle(
        name="TableCellCustom",
        fontName="Helvetica",
        fontSize=6.8,
        leading=8.5,
        textColor=DARK,
        splitLongWords=1,
    ))

    styles.add(ParagraphStyle(
        name="MetaCustom",
        fontName="Helvetica",
        fontSize=7,
        leading=9,
        textColor=MUTED,
    ))

    styles.add(ParagraphStyle(
        name="MetricValueCustom",
        fontName="Helvetica-Bold",
        fontSize=16,
        leading=18,
        textColor=NAVY,
        alignment=TA_CENTER,
    ))

    styles.add(ParagraphStyle(
        name="MetricLabelCustom",
        fontName="Helvetica",
        fontSize=7,
        leading=9,
        textColor=MUTED,
        alignment=TA_CENTER,
    ))

    return styles


# ---------------------------------------------------------
# HEADER / FOOTER
# ---------------------------------------------------------

def make_page_callback(report_type, project_name):
    report_label = f"{report_type} SECURITY REPORT"

    def draw_page(canvas, document):
        canvas.saveState()

        page_width, page_height = landscape(A4)

        # Top accent line
        canvas.setFillColor(TEAL)
        canvas.rect(
            0,
            page_height - 3 * mm,
            page_width,
            3 * mm,
            fill=1,
            stroke=0,
        )

        # Footer separator
        canvas.setStrokeColor(BORDER)
        canvas.setLineWidth(0.5)
        canvas.line(
            12 * mm,
            12 * mm,
            page_width - 12 * mm,
            12 * mm,
        )

        canvas.setFont("Helvetica-Bold", 7)
        canvas.setFillColor(NAVY)
        canvas.drawString(
            12 * mm,
            7.5 * mm,
            f"ALGOVERSE  |  {report_label}",
        )

        canvas.setFont("Helvetica", 7)
        canvas.setFillColor(MUTED)
        canvas.drawRightString(
            page_width - 12 * mm,
            7.5 * mm,
            f"{project_name}  |  Page {document.page}",
        )

        canvas.restoreState()

    return draw_page


# ---------------------------------------------------------
# TABLE GENERATOR
# ---------------------------------------------------------

def make_data_table(headers, rows, widths, styles):
    header_style = styles["TableHeaderCustom"]
    cell_style = styles["TableCellCustom"]

    data = [[para(header, header_style) for header in headers]]

    if rows:
        for row in rows:
            data.append([para(value, cell_style) for value in row])
    else:
        data.append([
            para("No matching records detected.", cell_style)
        ] + [
            para("", cell_style)
            for _ in range(len(headers) - 1)
        ])

    table = LongTable(
        data,
        colWidths=widths,
        repeatRows=1,
        hAlign="LEFT",
    )

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), WHITE),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [
            WHITE,
            LIGHT_GREY,
        ]),
        ("GRID", (0, 0), (-1, -1), 0.35, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))

    return table


# ---------------------------------------------------------
# SUMMARY CARDS
# ---------------------------------------------------------

def make_metrics(metrics, styles):
    cards = []

    for label, value in metrics:
        card = Table(
            [[para(value, styles["MetricValueCustom"])],
             [para(label.upper(), styles["MetricLabelCustom"])]],
            colWidths=[42 * mm],
        )

        card.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), LIGHT_BLUE),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
            ("LINEBELOW", (0, 0), (-1, 0), 1.5, TEAL),
            ("TOPPADDING", (0, 0), (-1, 0), 8),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 2),
            ("TOPPADDING", (0, 1), (-1, 1), 2),
            ("BOTTOMPADDING", (0, 1), (-1, 1), 7),
        ]))

        cards.append(card)

    return Table(
        [cards],
        colWidths=[44 * mm] * len(cards),
        hAlign="LEFT",
        style=TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ]),
    )


# ---------------------------------------------------------
# REPORT GENERATION
# ---------------------------------------------------------

def generate_report(input_file, output_file, report_type):
    with open(input_file, "r", encoding="utf-8") as file:
        data = json.load(file)

    is_sbom = report_type == "SBOM"

    components = get_components(data)
    crypto_assets = get_crypto_assets(data)

    metadata = data.get("metadata", {}) or {}
    metadata_component = metadata.get("component", {}) or {}

    project_name = (
        metadata_component.get("name")
        or "AlgoVerse"
    )

    spec_version = data.get("specVersion", "N/A")
    bom_version = data.get("version", "N/A")

    generated_at = datetime.now(timezone.utc).strftime(
        "%d %b %Y, %H:%M UTC"
    )

    styles = create_styles()

    if is_sbom:
        report_title = "SBOM REPORT"
        report_subtitle = "SOFTWARE BILL OF MATERIALS"
        section_title = "SOFTWARE COMPONENT INVENTORY"

        headers = [
            "Component",
            "Version",
            "Type",
            "License",
            "Package URL",
        ]

        rows = get_component_rows(components)

        table_widths = [
            48 * mm,
            23 * mm,
            25 * mm,
            30 * mm,
            140 * mm,
        ]

        metrics = [
            ("Components", len(components)),
            ("Dependencies", get_dependency_count(data)),
            (
                "Licenses",
                len({
                    license_name
                    for component in components
                    for license_name in get_licenses(component).split(", ")
                    if license_name != "N/A"
                }),
            ),
        ]

    else:
        report_title = "CBOM REPORT"
        report_subtitle = "CRYPTOGRAPHY BILL OF MATERIALS"
        section_title = "CRYPTOGRAPHIC ASSET INVENTORY"

        headers = [
            "Asset",
            "Asset Type",
            "Algorithm",
            "Protocol",
            "Certificate",
            "Related Material",
        ]

        rows = get_crypto_rows(crypto_assets)

        table_widths = [
            45 * mm,
            34 * mm,
            38 * mm,
            35 * mm,
            60 * mm,
            54 * mm,
        ]

        metrics = [
            ("Crypto Assets", len(crypto_assets)),
            (
                "Algorithms",
                len({
                    row[2]
                    for row in rows
                    if row[2] != "N/A"
                }),
            ),
            (
                "Protocols",
                len({
                    row[3]
                    for row in rows
                    if row[3] != "N/A"
                }),
            ),
        ]

    document = SimpleDocTemplate(
        output_file,
        pagesize=landscape(A4),
        rightMargin=12 * mm,
        leftMargin=12 * mm,
        topMargin=10 * mm,
        bottomMargin=18 * mm,
        title=f"{report_title} - {project_name}",
        author="AlgoVerse CI Pipeline",
    )

    # Compact report header
    header = Table(
        [[
            [
                Paragraph(
                    escape(report_title),
                    styles["ReportTitleCustom"],
                ),
                Spacer(1, 2),
                Paragraph(
                    escape(report_subtitle),
                    styles["ReportSubtitleCustom"],
                ),
            ],
            [
                Paragraph(
                    "<b>ALGOVERSE</b>",
                    ParagraphStyle(
                        "Brand",
                        fontName="Helvetica-Bold",
                        fontSize=10,
                        textColor=TEAL,
                        alignment=TA_CENTER,
                    ),
                ),
                Spacer(1, 4),
                Paragraph(
                    "SECURITY INVENTORY",
                    ParagraphStyle(
                        "BrandSmall",
                        fontName="Helvetica",
                        fontSize=6,
                        textColor=colors.HexColor("#C5D4E2"),
                        alignment=TA_CENTER,
                    ),
                ),
            ],
        ]],
        colWidths=[190 * mm, 75 * mm],
    )

    header.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), NAVY),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
        ("LINEBEFORE", (1, 0), (1, 0), 1, BLUE),
    ]))

    # Metadata table
    metadata_rows = [
        [
            para("PROJECT", styles["TableHeaderCustom"]),
            para(project_name, styles["TableCellCustom"]),
            para("GENERATED", styles["TableHeaderCustom"]),
            para(generated_at, styles["TableCellCustom"]),
            para("CYCLONEDX", styles["TableHeaderCustom"]),
            para(spec_version, styles["TableCellCustom"]),
        ],
        [
            para("BOM VERSION", styles["TableHeaderCustom"]),
            para(bom_version, styles["TableCellCustom"]),
            para("REPORT TYPE", styles["TableHeaderCustom"]),
            para(report_type, styles["TableCellCustom"]),
            para("SERIAL NUMBER", styles["TableHeaderCustom"]),
            para(data.get("serialNumber", "N/A"),
                 styles["TableCellCustom"]),
        ],
    ]

    metadata_table = Table(
        metadata_rows,
        colWidths=[
            25 * mm, 60 * mm,
            25 * mm, 55 * mm,
            25 * mm, 75 * mm,
        ],
    )

    metadata_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), NAVY),
        ("BACKGROUND", (2, 0), (2, -1), NAVY),
        ("BACKGROUND", (4, 0), (4, -1), NAVY),
        ("BACKGROUND", (1, 0), (1, -1), LIGHT_BLUE),
        ("BACKGROUND", (3, 0), (3, -1), LIGHT_BLUE),
        ("BACKGROUND", (5, 0), (5, -1), LIGHT_BLUE),
        ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))

    story = [
        header,
        Spacer(1, 4 * mm),
        metadata_table,
        Spacer(1, 4 * mm),
        Paragraph("EXECUTIVE SUMMARY", styles["SectionCustom"]),
        make_metrics(metrics, styles),
        Spacer(1, 3 * mm),
        Paragraph(section_title, styles["SectionCustom"]),
        make_data_table(headers, rows, table_widths, styles),
        Spacer(1, 3 * mm),
        Paragraph(
            "NOTE: This report represents assets detected in the "
            "generated CycloneDX document. N/A indicates unavailable "
            "or undetected information. Inventory completeness depends "
            "on scanner capabilities and available project files. "
            "This report is not a vulnerability assessment.",
            styles["MetaCustom"],
        ),
    ]

    page_callback = make_page_callback(report_type, project_name)

    document.build(
        story,
        onFirstPage=page_callback,
        onLaterPages=page_callback,
    )

    print(f"Generated {report_type} report: {output_file}")


# ---------------------------------------------------------
# CLI
# ---------------------------------------------------------

if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Generate professional SBOM and CBOM PDF reports."
    )

    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument(
        "--type",
        required=True,
        choices=["SBOM", "CBOM"],
    )

    args = parser.parse_args()

    generate_report(
        args.input,
        args.output,
        args.type,
    )
