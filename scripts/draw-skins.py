"""Repaint the four workshop sprites. Optional art tool: Python and Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw

DEST = Path(__file__).resolve().parents[1] / "assets" / "skins"
INK = "#53403d"


def make_pet(species, mood):
    image = Image.new("RGBA", (54, 49))
    d = ImageDraw.Draw(image)
    rect = d.rectangle
    poly = d.polygon
    oval = d.ellipse
    line = d.line
    fur, shade, patch, blush = {
        "miso": ("#ffeab9", "#e4b183", "#de9162", "#f39e90"),
        "sesame": ("#747277", "#56565f", "#b3adb0", "#e6a5aa"),
        "clover": ("#a8c77a", "#82aa66", "#759456", "#f2a093"),
        "puddle": ("#a0d8d4", "#76b6b5", "#c6eee5", "#e9a8a3"),
    }[species]
    cat = species in ("miso", "sesame")
    if cat:
        # A hooked, striped tail behind the body.
        tail = [(37,39),(43,37),(45,33),(45,28),(43,26),(44,22),(48,21),(51,24),
                (52,29),(51,36),(48,40),(43,42),(38,42)]
        poly(tail, patch, INK, 2)
        line([(46,26),(49,25),(50,26)], fill=fur, width=2)
        line([(46,32),(50,32)], fill=fur, width=2)
    if species != "puddle":
        oval((11,27,40,44), INK)
        oval((13,28,38,42), shade)
        oval((19,29,34,43), fur)
        for x in (13,28):
            rect((x,39,x+7,43), fill=INK)
            rect((x+1,39,x+6,42), fill=fur)
            d.point((x+4,42), fill=shade)
    if cat:
        # Oversized head, asymmetric ear marking and a cream blaze.
        points = [(6,22),(7,18),(9,16),(9,7),(10,4),(13,5),(20,11),(27,10),
                  (32,11),(39,5),(41,5),(42,8),(42,17),(45,20),(46,24),
                  (45,30),(41,33),(34,35),(19,35),(12,33),(7,29)]
        poly(points, fur, INK, 2)
        poly([(10,7),(13,8),(18,12),(13,16),(10,17)], patch)
        poly([(11,8),(15,12),(11,14)], blush)
        poly([(35,13),(40,8),(40,15),(37,17)], blush)
        poly([(29,12),(33,13),(36,11),(38,17),(40,19),(39,23),(35,24),(31,20),(29,19)], patch)
        line([(21,13),(23,16)], fill=shade, width=2)
        line([(25,12),(26,15)], fill=shade, width=2)
        poly([(8,26),(13,29),(18,31),(32,32),(40,29),(44,26),(43,30),
              (40,32),(33,34),(19,34),(12,32),(9,29)], shade)
        for x,step in [(4,1),(46,-1)]:
            line((x,24,x+4*step,25), fill=INK)
            line((x,28,x+4*step,27), fill=INK)
        left, right, eye_y = 17, 33, 22
    elif species == "clover":
        oval((6,12,44,35), INK)
        oval((8,13,42,33), fur)
        for x in (9,28):
            oval((x,6,x+13,22), INK)
            oval((x+2,8,x+11,20), fur)
        rect((11,17,40,22), fill=fur)
        oval((13,25,37,32), "#e1db9c")
        for x,y in [(9,23),(13,26),(38,22),(40,25)]:
            rect((x,y,x+1,y), fill=patch)
        left, right, eye_y = 15, 34, 15
    else:
        body = [(5,36),(7,30),(12,27),(14,19),(19,15),(25,13),(32,13),
                (36,16),(39,23),(42,27),(47,30),(50,35),(48,38),(43,40),
                (36,39),(30,42),(22,42),(16,40),(10,41),(5,39)]
        poly(body, fur, INK, 2)
        poly([(7,35),(12,37),(19,36),(24,38),(32,37),(40,35),(48,33),
              (48,36),(43,38),(36,37),(29,40),(22,40),(15,38),(9,39)], shade)
        rect((17,20,19,22),fill=patch)
        rect((20,18,24,20),fill=patch)
        line([(28,14),(30,8),(33,6)],fill=INK,width=2)
        poly([(30,10),(31,5),(36,2),(40,3),(38,7),(33,10)], "#98b577", INK)
        left, right, eye_y = 19, 34, 25
    for x in (left, right):
        if mood == "sleepy":
            line([(x-2,eye_y),(x-1,eye_y+1),(x+1,eye_y+1),(x+2,eye_y)],fill=INK,width=1)
        elif mood == "excited":
            line([(x-2,eye_y+1),(x-1,eye_y-1),(x+1,eye_y-1),(x+2,eye_y+1)],fill=INK,width=2)
        else:
            rect((x-1,eye_y-1,x+1,eye_y+2), fill="#473738")
            d.point((x-1,eye_y-1),fill="#fff5d8")
            if mood == "annoyed":
                dx = 1 if x==left else -1
                line((x-2*dx,eye_y-4,x+dx,eye_y-3),fill=INK)
    cheek_y = eye_y + (6 if species=="clover" else 4)
    for x in (left-4,right+2):
        rect((x,cheek_y,x+3,cheek_y+1), fill=blush)
    mx, my = (left+right)//2, eye_y + (7 if species=="clover" else 4)
    if cat:
        rect((mx-1,my-1,mx+1,my-1), fill="#b77569")
        d.point((mx,my),fill=INK)
    line([(mx-3,my+1),(mx-2,my+2),(mx-1,my+2),(mx,my+1),
          (mx+1,my+2),(mx+2,my+2),(mx+3,my+1)],fill=INK)
    if mood == "excited":
        rect((mx-1,my+2,mx+1,my+3),fill=INK)
        d.point((mx,my+3),fill=blush)
    return image


if __name__ == "__main__":
    DEST.mkdir(parents=True, exist_ok=True)
    for species in ("miso", "clover", "sesame", "puddle"):
        for mood in ("idle", "sleepy", "excited", "annoyed"):
            filename = species if mood == "idle" else f"{species}-{mood}"
            make_pet(species, mood).save(DEST / f"{filename}.png")
