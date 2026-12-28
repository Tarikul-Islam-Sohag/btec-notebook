import os
import re
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

SRC = "/home/antigravity/upload/90297f3c-6963-4285-9dcd-970a4ce0e739/butex_syllabus_text_version.txt"
OUT_DIR = "/home/antigravity/public/download/syllabus"
os.makedirs(OUT_DIR, exist_ok=True)

DEPT_META = {
    "YE": {
        "header": "DEPARTMENT OF YARN ENGINEERING",
        "title": "Yarn Engineering",
        "accent": colors.HexColor("#B45309"),
        "tint": colors.HexColor("#FFFBEB"),
    },
    "FE": {
        "header": "DEPARTMENT OF FABRIC ENGINEERING",
        "title": "Fabric Engineering",
        "accent": colors.HexColor("#0F766E"),
        "tint": colors.HexColor("#F0FDFA"),
    },
    "WPE": {
        "header": "DEPARTMENT OF WET PROCESS ENGINEERING",
        "title": "Wet Process Engineering",
        "accent": colors.HexColor("#BE123C"),
        "tint": colors.HexColor("#FFF1F2"),
    },
    "AE": {
        "header": "DEPARTMENT OF APPAREL ENGINEERING",
        "title": "Apparel Engineering",
        "accent": colors.HexColor("#1D4ED8"),
        "tint": colors.HexColor("#EFF6FF"),
    },
}

WPE_EXTRA_TERMS = {
    "Level-4, Term-1": [
        ("WPE 401", "Textile Coloration-II", "3", "3", "28", "72", "100"),
        ("WPE 402", "Textile Coloration-II (Practical)", "2", "1", "80", "20", "100"),
        ("WPE 403", "Textile Finishing", "3", "3", "28", "72", "100"),
        ("WPE 404", "Textile Finishing (Practical)", "2", "1", "80", "20", "100"),
        ("WPE 405", "Technical & Functional Textiles", "3", "3", "28", "72", "100"),
        ("WPE 407", "Environmental Studies", "3", "3", "28", "72", "100"),
        ("TEM 409", "Textile & Apparel Merchandizing", "3", "3", "28", "72", "100"),
        ("TEM 413", "Production Planning & Control", "3", "3", "28", "72", "100"),
    ],
    "Level-4, Term-2": [
        ("WPE 409", "Special Wet Processing", "3", "3", "28", "72", "100"),
        ("WPE 411", "Testing and Quality Control of Finished Textiles", "3", "3", "28", "72", "100"),
        ("WPE 412", "Testing and Quality Control of Finished Textiles (Practical)", "2", "1", "80", "20", "100"),
        ("HSS 401", "Sociology", "3", "3", "28", "72", "100"),
        ("WPE 414", "WPE Industrial Attachment (2 months)", "3", "3", "50", "50", "100"),
        ("WPE 416", "WPE Project Work", "3", "3", "50", "50", "100"),
        ("WPE 418", "WPE Comprehensive Viva", "-", "3", "-", "100", "100"),
    ],
}

TERM_ROMAN = {1: "I", 2: "II"}


def clean_math(text: str) -> str:
    repls = {
        r"$\chi^2$": "chi-square",
        r"$CO_3^{2-}$": "CO3(2-)",
        r"$SO_4^{2-}$": "SO4(2-)",
        r"$NO_3^-$": "NO3(-)",
        r"$Cl^-$": "Cl(-)",
        r"$NH_4^+$": "NH4(+)",
        r"$H_2SO_4$": "H2SO4",
        r"$CH_3COOH$": "CH3COOH",
        r"$KMnO_4$": "KMnO4",
        r"$Fe^{+2}$": "Fe(2+)",
        r"$K_2Cr_2O_7$": "K2Cr2O7",
        r"$Na_2CO_3$": "Na2CO3",
        r"$H_2O_2$": "H2O2",
    }
    for k, v in repls.items():
        text = text.replace(k, v)
    return text.replace("$", "")


def parse_source():
    with open(SRC, "r", encoding="utf-8") as f:
        lines = [line.rstrip("\n") for line in f]

    dept_sections = {}
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        for code, meta in DEPT_META.items():
            if line == meta["header"]:
                j = i + 2
                terms = {}
                cur_term = None
                while j < len(lines) and not lines[j].startswith("==="):
                    s = lines[j].strip()
                    if s.startswith("--- ") and s.endswith(" ---"):
                        cur_term = s[4:-4].strip()
                        terms[cur_term] = {"courses": [], "total": ""}
                    elif cur_term and re.match(r"^\d+\.\s+", s):
                        m = re.match(r"^\d+\.\s+([A-Z]{2,4}\s+\d{3})\s+-\s+(.+?)\s+\(([^)]+)\)$", s)
                        if m:
                            ccode, cname, meta_str = m.groups()
                            hrs = re.search(r"(\d+)\s*hrs", meta_str)
                            cr = re.search(r"(\d+)\s*Cr", meta_str)
                            c_m = re.search(r"C:(\d+)", meta_str)
                            f_m = re.search(r"F:(\d+)", meta_str)
                            t_m = re.search(r"Total:(\d+)", meta_str)
                            terms[cur_term]["courses"].append((
                                ccode,
                                cname,
                                hrs.group(1) if hrs else "-",
                                cr.group(1) if cr else "-",
                                c_m.group(1) if c_m else "-",
                                f_m.group(1) if f_m else "-",
                                t_m.group(1) if t_m else "-",
                            ))
                    elif cur_term and s.startswith("Total:"):
                        terms[cur_term]["total"] = s
                    j += 1
                if code == "WPE":
                    for tname, rows in WPE_EXTRA_TERMS.items():
                        if tname not in terms:
                            terms[tname] = {"courses": rows, "total": ""}
                dept_sections[code] = terms
                i = j - 1
                break
        i += 1

    detailed = {}
    in_detail = False
    cur_code = None
    cur_title = ""
    cur_body = []

    def flush():
        nonlocal cur_code, cur_title, cur_body
        if cur_code:
            detailed[cur_code] = {
                "title": cur_title,
                "body": [clean_math(b) for b in cur_body if b.strip()],
            }
        cur_code = None
        cur_title = ""
        cur_body = []

    for raw in lines:
        s = raw.strip()
        if s.startswith("DETAILED SYLLABUS:"):
            flush()
            in_detail = True
            continue
        if not in_detail:
            continue
        if s.startswith("===") or s.startswith("Price :"):
            continue
        m = re.match(r"^([A-Z]{2,4}\s+\d{3})(?:\s*\([^)]+\))?:\s*(.+)$", s)
        if m:
            flush()
            cur_code = m.group(1)
            cur_title = clean_math(m.group(2))
        elif cur_code and s:
            cur_body.append(s)
    flush()

    return dept_sections, detailed


class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, footer_label="", **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []
        self._footer_label = footer_label

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_footer(num_pages)
            super().showPage()
        super().save()

    def draw_footer(self, page_count):
        self.saveState()
        self.setStrokeColor(colors.HexColor("#CBD5E1"))
        self.setLineWidth(0.5)
        self.line(16 * mm, 13 * mm, A4[0] - 16 * mm, 13 * mm)
        self.setFont("Helvetica", 7.5)
        self.setFillColor(colors.HexColor("#64748B"))
        self.drawString(16 * mm, 8.5 * mm, f"BTEC NOTEBOOK  |  {self._footer_label}")
        self.drawRightString(A4[0] - 16 * mm, 8.5 * mm, f"Page {self._pageNumber} of {page_count}")
        self.restoreState()


def build_term_pdf(code, level, term, tdata, detailed):
    meta = DEPT_META[code]
    fname = f"BTEC-Syllabus-{code}-L{level}-T{term}.pdf"
    out_path = os.path.join(OUT_DIR, fname)
    term_label = f"Level {level}, Term {TERM_ROMAN[term]}"

    doc = SimpleDocTemplate(
        out_path,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=18 * mm,
        title=f"{code} {term_label} Syllabus — BTEC NOTEBOOK",
        author="BTEC NOTEBOOK (BUTEX Curriculum)",
    )

    s_banner_sub = ParagraphStyle("bs", fontName="Helvetica-Bold", fontSize=8.2, textColor=colors.white, leading=11)
    s_banner_title = ParagraphStyle("bt", fontName="Helvetica-Bold", fontSize=16.5, textColor=colors.white, leading=20)
    s_banner_desc = ParagraphStyle("bd", fontName="Helvetica", fontSize=9.2, textColor=colors.HexColor("#F1F5F9"), leading=13)
    s_h1 = ParagraphStyle("h1", fontName="Helvetica-Bold", fontSize=12, textColor=meta["accent"], spaceBefore=10, spaceAfter=5)
    s_cell = ParagraphStyle("cell", fontName="Helvetica", fontSize=8.4, leading=11, textColor=colors.HexColor("#0F172A"))
    s_cell_b = ParagraphStyle("cellb", fontName="Helvetica-Bold", fontSize=8.4, leading=11, textColor=colors.HexColor("#0F172A"))
    s_hdr = ParagraphStyle("hdr", fontName="Helvetica-Bold", fontSize=8.2, leading=10, textColor=colors.white)
    s_course_hdr = ParagraphStyle("ch", fontName="Helvetica-Bold", fontSize=10, textColor=meta["accent"], spaceBefore=9, spaceAfter=3, leading=13)
    s_body = ParagraphStyle("body", fontName="Helvetica", fontSize=8.8, leading=12.4, textColor=colors.HexColor("#1E293B"), spaceAfter=2.2)
    s_bullet = ParagraphStyle("bullet", fontName="Helvetica", fontSize=8.6, leading=12, leftIndent=11, firstLineIndent=-6, textColor=colors.HexColor("#1E293B"), spaceAfter=1.8)
    s_note = ParagraphStyle("note", fontName="Helvetica-Oblique", fontSize=8.2, leading=11.5, textColor=colors.HexColor("#475569"))

    story = []

    banner_tbl = Table(
        [
            [Paragraph(f"BUTEX CURRICULUM &nbsp;•&nbsp; BTEC BARISHAL &nbsp;•&nbsp; {code}", s_banner_sub)],
            [Paragraph(f"{meta['title']} — {term_label}", s_banner_title)],
            [Paragraph(f"Course Structure, Marks Distribution &amp; Detailed Syllabus ({len(tdata['courses'])} Courses)", s_banner_desc)],
        ],
        colWidths=[A4[0] - 32 * mm],
    )
    banner_tbl.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), meta["accent"]),
        ("LEFTPADDING", (0, 0), (-1, -1), 16),
        ("RIGHTPADDING", (0, 0), (-1, -1), 16),
        ("TOPPADDING", (0, 0), (0, 0), 14),
        ("BOTTOMPADDING", (0, -1), (-1, -1), 14),
        ("TOPPADDING", (0, 1), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, 1), 2),
        ("ROUNDEDCORNERS", [8, 8, 8, 8]),
    ]))
    story.append(banner_tbl)
    story.append(Spacer(1, 10))

    # Course Structure Table
    story.append(Paragraph("Course Structure &amp; Marks Distribution", s_h1))
    col_w = [10 * mm, 21 * mm, 82 * mm, 12 * mm, 12 * mm, 13 * mm, 13 * mm, 15 * mm]
    tbl_data = [[
        Paragraph("SL", s_hdr),
        Paragraph("Code", s_hdr),
        Paragraph("Course Title", s_hdr),
        Paragraph("Hrs", s_hdr),
        Paragraph("Cr", s_hdr),
        Paragraph("Cont.", s_hdr),
        Paragraph("Final", s_hdr),
        Paragraph("Total", s_hdr),
    ]]
    total_cr = 0
    total_hrs = 0
    for idx, (cc, cn, hrs, cr, cm, fm, tot) in enumerate(tdata["courses"], 1):
        if hrs.isdigit():
            total_hrs += int(hrs)
        if cr.isdigit():
            total_cr += int(cr)
        tbl_data.append([
            Paragraph(str(idx), s_cell),
            Paragraph(f"<b>{escape(cc)}</b>", s_cell),
            Paragraph(escape(cn), s_cell),
            Paragraph(escape(hrs), s_cell),
            Paragraph(escape(cr), s_cell),
            Paragraph(escape(cm), s_cell),
            Paragraph(escape(fm), s_cell),
            Paragraph(f"<b>{escape(tot)}</b>", s_cell),
        ])

    summary_text = tdata["total"] if tdata["total"] else f"Total: {total_hrs} hrs/wk, {total_cr} Credits, {len(tdata['courses'])} Courses"
    tbl_data.append([
        Paragraph("", s_cell),
        Paragraph("", s_cell),
        Paragraph(f"<b>{escape(summary_text)}</b>", s_cell_b),
        Paragraph("", s_cell), Paragraph("", s_cell),
        Paragraph("", s_cell), Paragraph("", s_cell), Paragraph("", s_cell),
    ])

    t = Table(tbl_data, colWidths=col_w, repeatRows=1)
    last = len(tbl_data) - 1
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), meta["accent"]),
        ("ROWBACKGROUNDS", (0, 1), (-1, last - 1), [colors.white, colors.HexColor("#F8FAFC")]),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#CBD5E1")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 4.5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
        ("ALIGN", (3, 0), (-1, -1), "CENTER"),
        ("SPAN", (2, last), (-1, last)),
        ("BACKGROUND", (0, last), (-1, last), meta["tint"]),
    ]))
    story.append(t)
    story.append(Spacer(1, 10))

    # Detailed Topic Syllabus for this term's courses
    story.append(Paragraph("Detailed Topic-wise Syllabus", s_h1))
    story.append(HRFlowable(width="100%", thickness=0.8, color=meta["accent"], spaceAfter=6))

    missing = []
    for cc, cn, *_ in tdata["courses"]:
        det = detailed.get(cc)
        if not det:
            missing.append(f"{cc} — {cn}")
            continue
        items = [Paragraph(f"{escape(cc)}: {escape(det['title'])}", s_course_hdr)]
        for b in det["body"]:
            if b.startswith("- "):
                items.append(Paragraph(f"&bull; {escape(b[2:])}", s_bullet))
            else:
                items.append(Paragraph(escape(b), s_body))
        items.append(Spacer(1, 5))
        if len(items) <= 10:
            story.append(KeepTogether(items))
        else:
            story.extend(items)

    if missing:
        story.append(Spacer(1, 6))
        story.append(Paragraph("Courses without extended topic outline in source text:", s_note))
        for mline in missing:
            story.append(Paragraph(f"&bull; {escape(mline)}", s_note))

    def make_canvas(*args, **kwargs):
        return NumberedCanvas(*args, footer_label=f"BUTEX Syllabus — {code} {term_label}", **kwargs)

    doc.build(story, canvasmaker=make_canvas)
    return fname, os.path.getsize(out_path), len(tdata["courses"]), total_cr


def main():
    # Remove old 4 combined PDFs
    for code in ["AE", "WPE", "YE", "FE"]:
        old = os.path.join(OUT_DIR, f"BTEC-Syllabus-{code}.pdf")
        if os.path.exists(old):
            os.remove(old)

    dept_sections, detailed = parse_source()
    manifest = []
    for code in ["AE", "WPE", "YE", "FE"]:
        for level in [1, 2, 3, 4]:
            for term in [1, 2]:
                key = f"Level-{level}, Term-{term}"
                tdata = dept_sections[code].get(key)
                if not tdata:
                    print(f"MISSING {code} {key}")
                    continue
                fname, fsize, ncourses, total_cr = build_term_pdf(code, level, term, tdata, detailed)
                manifest.append({
                    "department": code,
                    "level": level,
                    "term": term,
                    "filename": fname,
                    "size": fsize,
                    "courses": ncourses,
                    "credits": total_cr,
                })
                print(f"  {fname:32s}  {fsize/1024:5.1f} KB  ({ncourses:2d} courses, {total_cr:2d} Cr)")
    print(f"Generated {len(manifest)} separate Level-Term syllabus PDFs!")


if __name__ == "__main__":
    main()
