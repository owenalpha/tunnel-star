# Builds test footage from one real frame: two real people cut out and moved about.
import cv2,numpy as np,sys
name,scaleB,same=sys.argv[1],float(sys.argv[2]),sys.argv[3]=='same'
im=cv2.resize(cv2.imread('f0.png'),(1280,720),interpolation=cv2.INTER_AREA); H,W=im.shape[:2]
def cut(x0,x1,y0,y1):
    m=np.zeros((H,W),np.uint8); cv2.grabCut(im,m,(x0,y0,x1-x0,y1-y0),np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_RECT)
    a=((m==1)|(m==3)).astype(np.uint8)*255; a=cv2.GaussianBlur(a,(3,3),0); return im[y0:y1,x0:x1],a[y0:y1,x0:x1]
A=cut(427,575,172,626); B=cut(607,768,150,600)
bg=cv2.resize(im[:,815:955],(W,H)); bg=cv2.GaussianBlur(bg,(0,0),6)
def put(f,s,cx,foot,k):
    c,a=[cv2.resize(q,None,fx=k,fy=k,interpolation=cv2.INTER_AREA) for q in s]; h,w=a.shape; x=int(cx-w/2); y=int(foot-h)
    xa,ya=max(0,x),max(0,y); xb,yb=min(W,x+w),min(H,y+h)
    if xb<=xa: return
    a=a[ya-y:yb-y,xa-x:xb-x,None]/255.; f[ya:yb,xa:xb]=(f[ya:yb,xa:xb]*(1-a)+c[ya-y:yb-y,xa-x:xb-x]*a).astype(np.uint8)
if same: B=A
FPS=30; 
ease=lambda t,a,b:(lambda k:k*k*(3-2*k))(min(1,max(0,(t-a)/(b-a))))
v=cv2.VideoWriter(name+'.avi',cv2.VideoWriter_fourcc(*'MJPG'),FPS,(W,H)); beat=60/112
L,R=370,910   # raw camera: image left is player 2
for n in range(FPS*56):
    t=n/FPS; k=ease(t,24,26)-ease(t,33,35)
    xa=L+(R-L)*k; xb=R-(R-L)*k           # A starts image-left = player 2
    out=ease(t,42,43)-ease(t,46,47); xa-=out*600
    lift=lambda ph:max(0,np.sin(t*np.pi/beat/2+ph))**6*70 if t>12 else 0
    f=bg.copy(); items=[(A,xa,665-lift(0),1.28),(B,xb,655-lift(1),1.28*scaleB)]
    for s,x,y,q in sorted(items,key=lambda i:i[3]): put(f,s,x,y,q)
    v.write(f)
v.release()
