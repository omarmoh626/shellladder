"""Sample data builders shared by the practice exercises and variations. Everything here is fictional:
people, departments and addresses are invented; IP addresses come from the documentation ranges
(192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24) that are never routed."""
import gzip
import io
import tarfile

FIRST = ["Amira", "Boris", "Chen", "Dalia", "Emeka", "Farah", "Goran", "Hana", "Ivo", "Jun", "Kofi", "Lena", "Mateo", "Nia",
         "Omid", "Priya", "Quinn", "Rafa", "Sana", "Tomas", "Uma", "Viktor", "Wen", "Xavi", "Yara", "Zane"]
LAST = ["Abara", "Bekele", "Cardoso", "Dimitrov", "Eriksen", "Fofanah", "Garza", "Haddad", "Ibarra", "Jovanovic", "Kowal",
        "Laurent", "Mbeki", "Novak", "Okafor", "Petrov", "Quist", "Rahman", "Santos", "Takeda", "Ueda", "Varga", "Weiss"]
DEPARTMENTS = ["Pharmacy", "Nursing", "HelpDesk", "Records", "Facilities"]
ROLES = {"Pharmacy": ["pharmacist", "technician"], "Nursing": ["nurse", "charge nurse"], "HelpDesk": ["analyst", "lead"],
         "Records": ["clerk", "supervisor"], "Facilities": ["engineer", "coordinator"]}
PATHS = ["/", "/index.html", "/login", "/logout", "/reports/daily", "/reports/weekly", "/static/app.css", "/static/app.js",
         "/api/orders", "/api/stock", "/api/staff", "/help", "/admin", "/health"]
NETS = ["192.0.2", "198.51.100", "203.0.113"]
ITEMS = ["gauze roll", "nitrile gloves M", "nitrile gloves L", "saline 500ml", "syringe 5ml", "syringe 10ml", "alcohol wipes",
         "face masks", "thermometer cover", "sharps bin", "bandage 5cm", "bandage 10cm", "tape roll", "cotton swabs",
         "specimen cup", "ice pack", "gown", "hair cover", "label sheet", "pen blue", "pen black", "stapler", "paper A4",
         "toner black", "usb cable", "badge holder", "lanyard", "batteries AA", "batteries AAA", "hand soap",
         "sanitiser 1L", "trash bags", "mop head", "bucket", "ladder small", "torch", "extension lead", "label tape",
         "cable ties", "door sign"]


def people(rng, n):
    seen, out = set(), []
    while len(out) < n:
        name = f"{rng.choice(FIRST)} {rng.choice(LAST)}"
        if name in seen:
            continue
        seen.add(name)
        dept = rng.choice(DEPARTMENTS)
        out.append((name, dept, rng.choice(ROLES[dept]), 1000 + rng.randrange(9000)))
    return out


def people_csv(rng, n):
    return "name,department,role,ext\n" + "".join(f"{a},{b},{c},{d}\n" for a, b, c, d in people(rng, n))


def access_log(rng, n):
    lines = []
    for i in range(n):
        ip = f"{rng.choice(NETS)}.{1 + rng.randrange(40)}"
        path = rng.choice(PATHS)
        status = rng.choices([200, 200, 200, 301, 304, 403, 404, 500], k=1)[0]
        size = rng.randrange(120, 90000) if status != 304 else 0
        method = "POST" if path in ("/login", "/api/orders") and rng.random() < 0.7 else "GET"
        lines.append(f'{ip} - - [12/Mar/2025:{8 + i // 20:02d}:{(i * 3) % 60:02d}:{(i * 7) % 60:02d} +0000] '
                     f'"{method} {path} HTTP/1.1" {status} {size}')
    return "\n".join(lines) + "\n"


def tar_gz(files):
    """files: {name: text}. Deterministic bytes (fixed times and owners) so the same instance gives the same file."""
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.GNU_FORMAT) as t:
        for name, text in files.items():
            data = text.encode() if isinstance(text, str) else text
            ti = tarfile.TarInfo(name)
            ti.size, ti.mtime, ti.mode, ti.uname, ti.gname = len(data), 1700000000, 0o644, "staff", "staff"
            t.addfile(ti, io.BytesIO(data))
    return buf.getvalue()


def gzip_bytes(raw):
    return gzip.compress(raw, 9, mtime=0)
