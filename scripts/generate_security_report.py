
import argparse
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    PageBreak,
    KeepTogether,
)


NAVY = colors.HexColor("#17365D")
BLUE = colors.HexColor("#2878B5")
LIGHT_BLUE = colors.HexColor("#EAF2F8")
LIGHT_GREY = colors.HexColor("#F3F5F7")
DARK = colors.HexColor("#263238")
GREY = colors.HexColor("#667085")


def safe(value):
    if value is None or value == "":
        return "N/A"

    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False)

    return str(value)


def paragraph(value, style):
    return Paragraph(escape(safe(value)), style)


def get_components(data):
    return data.get("components", []) or []


def get_licenses(component):
    licenses = []

    for item in component.get("licenses", []) or []:
        license_data = item.get("license", {})
        expression = item.get("expression")

        if expression:
            licenses.append(expression)
        elif license_data:
            licenses.append(
                license_data.get("name")
                or license_data.get("id")
                or "Unknown"
            )

    return ", ".join(licenses) or "N/A"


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
            component.get("scope", "N/A"),
        ])

    return rows


def get_crypto_assets(data):
    assets = list(data.get("cryptoAssets", []) or [])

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
        related_material = (
            crypto.get("relatedCryptoMaterialProperties", {}) or {}
        )

        asset_type = crypto.get("assetType", "N/A")

        if isinstance(asset_type, dict):
            asset_type = asset_type.get("value", asset_type)

        algorithms = algorithm.get("primitive")
        algorithm_name = (
            algorithm.get("parameterSetIdentifier")
            or algorithm.get("curve")
            or algorithm.get("executionEnvironment")
            or algorithms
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
            related_material.get("id")
            or related_material.get("type")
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


def make_table(headers, rows, widths, styles):
    cell_style = styles["TableCell"]
    header_style = styles["TableHeader"]

    table_data = [
        [paragraph(header, header_style) for header in headers]
    ]

    if rows:
        for row in rows:
            table_data.append([
                paragraph(value, cell_style) for value in row
            ])
    else:
        table_data.append([
            paragraph("No records detected in the generated BOM.", cell_style)
        ] + [
            paragraph("", cell_style)
            for _ in range(len(headers) - 1)
        ])

    table = Table(
        table_data,
        colWidths=widths,
        repeatRows=1,
        hAlign="LEFT",
    )

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("BACKGROUND", (0, 1), (-1, -1), colors.white),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [
            colors.white,
            LIGHT_GREY
        ]),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#D7DDE3")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))

    return table


def draw_page(canvas, document):
    canvas.saveState()

    width, height = landscape(A4)

    canvas.setStrokeColor(colors.HexColor("#D7DDE3"))
    canvas.line(
        15 * mm,
        13 * mm,
        width - 15 * mm,
        13 * mm
    )

    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(GREY)

    canvas.drawString(
        15 * mm,
        8 * mm,
        "AlgoVerse | Security Inventory Report"
    )

    canvas.drawRightString(
        width - 15 * mm,
        8 * mm,
        f"Page {document.page}"
    )

    canvas.restoreState()


def generate_report(input_file, output_file, report_type):
    with open(input_file, "r", encoding="utf-8") as file:
        data = json.load(file)

    is_sbom = report_type.upper() == "SBOM"

    components = get_components(data)
    crypto_assets = get_crypto_assets(data)

    if is_sbom:
        records = components
        report_title = "Software Bill of Materials"
        subtitle = "Software Component Inventory"
        headers = [
            "Component",
            "Version",
            "Type",
            "License",
            "Package URL",
            "Scope",
        ]
        rows = get_component_rows(components)
        table_widths = [
            42 * mm, 22 * mm, 23 * mm,
            30 * mm, 90 * mm, 20 * mm
        ]
        record_label = "Software Components"
    else:
        records = crypto_assets
        report_title = "Cryptography Bill of Materials"
        subtitle = "Cryptographic Asset Inventory"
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
            45 * mm, 30 * mm, 38 * mm,
            35 * mm, 55 * mm, 35 * mm
        ]
        record_label = "Cryptographic Assets"

    metadata = data.get("metadata", {}) or {}
    tool_info = metadata.get("tools", {}) or {}

    if isinstance(tool_info, dict):
        tool_names = [
            item.get("name", "Unknown")
            for item in tool_info.get("components", []) or []
        ]
    else:
        tool_names = [
            item.get("name", "Unknown")
            for item in tool_info or []
        ]

    project_name = (
        metadata.get("component", {}).get("name")
        if isinstance(metadata.get("component"), dict)
        else None
    ) or "AlgoVerse"

    spec_version = data.get("specVersion", "N/A")
    bom_version = data.get("version", "N/A")
    serial_number = data.get("serialNumber", "N/A")

    styles = getSampleStyleSheet()

    styles.add(ParagraphStyle(
        name="ReportTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=23,
        leading=28,
        textColor=NAVY,
        alignment=TA_CENTER,
        spaceAfter=8,
    ))

    styles.add(ParagraphStyle(
        name="Subtitle",
        parent=styles["Normal"],
        fontSize=11,
        textColor=GREY,
        alignment=TA_CENTER,
        spaceAfter=18,
    ))

    styles.add(ParagraphStyle(
        name="SectionHeading",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=13,
        textColor=NAVY,
        spaceBefore=12,
        spaceAfter=8,
    ))

    styles.add(ParagraphStyle(
        name="TableHeader",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=7,
        leading=9,
        textColor=colors.white,
    ))

    styles.add(ParagraphStyle(
        name="TableCell",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=6.5,
        leading=8,
        textColor=DARK,
        splitLongWords=1,
    ))

    styles.add(ParagraphStyle(
        name="SmallInfo",
        parent=styles["Normal"],
        fontSize=8,
        leading=11,
        textColor=GREY,
    ))

    document = SimpleDocTemplate(
        output_file,
        pagesize=landscape(A4),
        rightMargin=15 * mm,
        leftMargin=15 * mm,
        topMargin=17 * mm,
        bottomMargin=20 * mm,
        title=f"{report_type} Report - {project_name}",
        author="AlgoVerse CI Pipeline",
    )

    generated_at = datetime.now(timezone.utc).strftime(
        "%d %B %Y, %H:%M UTC"
    )

    summary_items = [
        ("Project", project_name),
        ("BOM Standard", f"CycloneDX {spec_version}"),
        ("BOM Version", bom_version),
        (record_label, len(records)),
    ]

    if is_sbom:
        summary_items.extend([
            ("Dependencies", get_dependency_count(data)),
            (
                "Unique Component Types",
                len(set(c.get("type", "Unknown") for c in components))
            ),
        ])

    story = [
        Spacer(1, 15 * mm),
        Paragraph(escape(report_title), styles["ReportTitle"]),
        Paragraph(escape(subtitle), styles["Subtitle"]),
        Spacer(1, 5 * mm),
    ]

    metadata_rows = [
        [paragraph("Project", styles["TableHeader"]),
         paragraph(project_name, styles["TableCell"]),
         paragraph("Generated", styles["TableHeader"]),
         paragraph(generated_at, styles["TableCell"])],
        [paragraph("CycloneDX Version", styles["TableHeader"]),
         paragraph(spec_version, styles["TableCell"]),
         paragraph("BOM Version", styles["TableHeader"]),
         paragraph(bom_version, styles["TableCell"])],
    ]

    metadata_table = Table(
        metadata_rows,
        colWidths=[35 * mm, 65 * mm, 35 * mm, 85 * mm],
    )

    metadata_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), NAVY),
        ("BACKGROUND", (2, 0), (2, -1), NAVY),
        ("BACKGROUND", (1, 0), (1, -1), LIGHT_BLUE),
        ("BACKGROUND", (3, 0), (3, -1), LIGHT_BLUE),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.white),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))

    story.extend([
        metadata_table,
        Spacer(1, 8 * mm),
        Paragraph("Executive Summary", styles["SectionHeading"]),
    ])

    summary_rows = []

    for label, value in summary_items:
        summary_rows.append([
            paragraph(label, styles["TableCell"]),
            paragraph(value, styles["TableCell"]),
        ])

    summary_table = Table(
        summary_rows,
        colWidths=[65 * mm, 65 * mm],
    )

    summary_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), LIGHT_BLUE),
        ("ROWBACKGROUNDS", (1, 0), (1, -1), [
            colors.white,
            LIGHT_GREY
        ]),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#D7DDE3")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))

    story.extend([
        summary_table,
        Spacer(1, 6 * mm),
        Paragraph("Inventory Details", styles["SectionHeading"]),
        make_table(headers, rows, table_widths, styles),
        Spacer(1, 8 * mm),
        Paragraph(
            "Report notes: This report reflects the assets detected "
            "in the generated CycloneDX document. Missing fields are "
            "shown as N/A. Detection completeness depends on the "
            "available source files, manifests, lockfiles and scanner "
            "capabilities. This report is an inventory, not a "
            "vulnerability assessment.",
            styles["SmallInfo"],
        ),
    ])

    document.build(
        story,
        onFirstPage=draw_page,
        onLaterPages=draw_page,
    )

    print(f"{report_type} PDF generated: {output_file}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()

    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--type", required=True, choices=["SBOM", "CBOM"])

    args = parser.parse_args()

    generate_report(
        args.input,
        args.output,
        args.type,
    )
