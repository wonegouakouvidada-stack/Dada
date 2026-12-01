from pathlib import Path
from jinja2 import Environment, FileSystemLoader, select_autoescape
from weasyprint import HTML

CV_TEMPLATES = {"classic", "modern", "compact"}
env = Environment(loader=FileSystemLoader(Path(__file__).parent.parent / "templates"),
                  autoescape=select_autoescape())

def render_pdf(kind: str, data: dict) -> bytes:
    if kind == "cv":
        t = data.get("template")
        name = f"cv_{t if t in CV_TEMPLATES else 'classic'}.html"  # liste blanche : pas de chemin libre
    else:
        name = "letter.html"
    return HTML(string=env.get_template(name).render(d=data)).write_pdf()
