from PIL import Image, ImageDraw
INK,RED,SAF,PAPER=(14,90,67),(232,85,45),(255,180,67),(255,255,255)
def icon(size,pad,round_):
    S=1024; im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.rounded_rectangle([0,0,S,S],230 if round_ else 0,fill=INK)
    c=S/2; k=(S/2-pad)
    # стол-ромб и четыре стула
    d.polygon([(c,c-k*.55),(c+k*.55,c),(c,c+k*.55),(c-k*.55,c)],fill=RED)
    d.polygon([(c,c-k*.24),(c+k*.24,c),(c,c+k*.24),(c-k*.24,c)],fill=SAF)
    r=k*.17
    for x,y in [(-.55,-.55),(.55,-.55),(-.55,.55),(.55,.55)]:
        d.ellipse([c+x*k-r,c+y*k-r,c+x*k+r,c+y*k+r],fill=PAPER)
    return im.resize((size,size),Image.LANCZOS)
icon(192,110,True).save('public/icons/icon-192.png')
icon(512,110,True).save('public/icons/icon-512.png')
icon(512,210,False).save('public/icons/maskable.png')
