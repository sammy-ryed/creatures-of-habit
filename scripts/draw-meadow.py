"""Draw the starter's cozy meadow using a small pixel canvas. Requires Pillow."""
from pathlib import Path
import math
import random
from PIL import Image, ImageDraw

RNG = random.Random(1317)
W, H = 480, 216
img = Image.new("RGB", (W, H), "#bfd9d3")
d = ImageDraw.Draw(img)


def rect(x, y, w, h, color):
    x, y = round(x), round(y)
    d.rectangle((x, y, x + max(1, round(w)) - 1, y + max(1, round(h)) - 1), fill=color)


def cloud(x, y, size):
    for dx, dy, w, h in [(0,7,45,4),(5,4,31,7),(12,1,12,10),(16,0,6,10),
                          (22,3,5,8),(29,5,10,5),(40,8,11,2)]:
        rect(x+int(dx*size), y+int(dy*size), max(1,int(w*size)), max(1,int(h*size)), "#f6e8c7")
    rect(x+int(6*size), y+int(10*size), max(1,int(34*size)), 1, "#e8dec2")


def ridge(y, height, palette, phases):
    def level(x):
        value = sum(amplitude * math.sin(x / wavelength + phase)
                    for amplitude, wavelength, phase in phases)
        return y + round(value * height / 2) * 2
    top = [(x, level(x)) for x in range(-3, W+5, 3)]
    d.polygon(top+[(W,H),(0,H)],fill=palette[0])
    for x,a in top:
        if RNG.random() < .42:
            rect(x, a+RNG.randint(1,4), RNG.randint(2,6), 1, palette[1])


def evergreen(x, y, s, far=False):
    a,b,c = ("#89a899","#9bb4a0","#b0bea5") if far else ("#577e70","#71947a","#91aa84")
    rect(x-s, y-3*s, 2*s, 4*s, a)
    for tier,width in [(0,3),(2,5),(5,7)]:
        cy=y+s*(tier-14)
        for i in range(4):
            r=round((i+1)*width/4)*s
            rect(x-r,cy+i*s*2,2*r+1,2*s,a)
            rect(x-r,cy+i*s*2,max(1,r),s,b)
        rect(x-s,cy+s, s,s,c)


def fence(x,y,n):
    for i in range(n-1):
        rect(x+i*10,y+1,10,2,"#bdad80")
        rect(x+i*10,y+5,10,2,"#c6b588")
    for i in range(n):
        rect(x+i*10,y,2,9,"#a89b74")
        rect(x+i*10,y-1,1,8,"#d3bc88")


def flower(x,y,color,scale=1):
    rect(x,y,scale,4*scale,"#75986c")
    rect(x-scale,y+2*scale,scale,scale,"#83a272")
    rect(x-scale,y-2*scale,3*scale,3*scale,color)
    rect(x,y-3*scale,scale,5*scale,color)
    rect(x,y-scale,scale,scale,"#dda569")


for y, color in [(13,"#c6dcd3"),(35,"#cde0d1"),(58,"#d6e2cf"),(80,"#e2e4cc"),(101,"#eae5cc")]:
    rect(0,y,W,H-y,color)
# Warm sun peeks through faded peaks.
d.ellipse((361,18,390,47),fill="#f9dfab")
d.ellipse((365,21,386,42),fill="#fbe5b8")
for x,y,s in [(16,25,.95),(115,17,.65),(186,46,.52),(305,32,1.0),(406,44,.8)]:
    cloud(x,y,s)
ridge(86,23,("#b4c6b5","#c2ceba"),[(.8,42,.9),(.5,26,.8),(.12,8,2)])
ridge(100,17,("#a4bba8","#b3c5ad"),[(.8,52,1.9),(.63,29,.5),(.1,7,.4)])
for x in range(-7,486,5):
    y = round(111+9*math.sin(x/35))
    evergreen(x+RNG.randint(-2,2),y,RNG.choice([.45,.6,.75]),True)
ridge(121,11,("#9db995","#a8bf99"),[(.85,57,0),(.3,21,2)])
for x in [8,15,24,30,40,53,85,99,105,310,323,341,350,370,409,435,455,471]:
    evergreen(x,128+int(7*math.sin(x/41)),RNG.choice([.65,.8,1]),True)
ridge(133,8,("#b7c792","#cad099"),[(1,64,1),(.25,32,1)])
for _ in range(170):
    x,y=RNG.randrange(W),RNG.randrange(139,162)
    rect(x,y,RNG.randrange(1,5),1,RNG.choice(["#abbe8d","#c6cc95","#bcc995"]))
fence(326,135,11)
fence(35,143,6)
# A tiny tile-roof cottage behind the fence and a smoking chimney.
rect(385,107,24,24,"#987e65")
rect(387,109,20,21,"#ebd2aa")
rect(394,117,6,13,"#977e69")
rect(401,113,4,6,"#879d90")
rect(402,113,3,3,"#ffe3aa")
rect(403,98,3,8,"#978778")
d.polygon([(381,109),(391,98),(404,98),(414,109)],fill="#9d786a")
for i in range(5):
    rect(385+i*2,106-i*2,13,2,["#bb9277","#c6987b"][i%2])
for i in range(6):
    rect(404+i,95-i*3,2+i//3,2,"#e6e1c6")
# Shallow creek snakes in and out of the left edge.
river=[(-2,153),(81,151),(101,153),(83,157),(47,159),(36,162),(70,164),
       (86,167),(79,170),(35,171),(0,176),(-2,170),(47,167),(45,166),
       (6,164),(0,162),(17,158),(67,155),(-2,156)]
d.polygon(river, fill="#87b2aa")
for x,y,w in [(0,154,57),(33,157,21),(46,165,17),(0,171,13),(63,168,12)]:
    rect(x,y,w,1,"#c4d5ba")
ridge(169,7,("#b3c585","#c6cb8b"),[(1,70,2),(.32,28,.1)])
# Warm patches on the meadow and a winding trail to the cottage.
d.polygon([(359,137),(364,137),(341,147),(323,152),(330,157),(356,162),(373,171),
           (362,171),(348,165),(318,159),(312,155),(315,151),(336,146)], fill="#c9c397")
d.polygon([(0,190),(60,180),(122,180),(181,185),(240,184),(266,187),(217,192),
           (125,190),(65,191),(0,202)],fill="#b9c889")
for _ in range(590):
    x,y=RNG.randrange(W),RNG.randrange(174,H)
    c=RNG.choice(["#a3b87f","#bfcc90","#c7ce90","#9fb37e"])
    rect(x,y,RNG.choice([1,2,2,3,4]),1,c)
    if RNG.random()<.09:
        rect(x+1,y-2,1,2,c)
for x,y,s in [(2,163,1.8),(14,161,1.25),(25,161,1.55),(454,148,1.45),(466,153,2),(478,147,1.7)]:
    evergreen(x,y,s)
# Daisies and little sprigs loosely frame the pet's feet.
for cx,cy,r in [(28,194,16),(84,186,12),(145,203,18),(316,194,14),(386,184,15),(459,202,14)]:
    for _ in range(6):
        flower(cx+RNG.randint(-r,r),cy+RNG.randint(-5,5),
               RNG.choice(["#f6eabe","#f1d8b2","#e5b7a1"]),1)
for x,y in [(102,191),(351,183),(16,171),(433,197)]:
    rect(x,y,7,2,"#99a88b")
    rect(x+2,y-2,3,2,"#c5c6a7")
img.save(Path(__file__).resolve().parents[1] / "assets" / "meadow.png")
