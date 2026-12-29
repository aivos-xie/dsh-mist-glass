import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
W,H=2560,1600
x=np.linspace(0,1,W,dtype='f')[None,:]
y=np.linspace(0,1,H,dtype='f')[:,None]
rng=np.random.default_rng(37)
def rgb(h):return np.array(list(bytes.fromhex(h)),dtype='f')
def mix(a,b,t):return a+(b-a)*np.clip(t,0,1)[...,None]
def save(a,i):
 a+=rng.normal(0,1.35,(H,W,1)).astype('f')
 Image.fromarray(a.clip(0,255).astype('uint8')).save(f'wall/{i}.webp',quality=90)
for i,p in enumerate(['477ac7 aae5ff ffe3c9 719bcc 0b3766','644d99 f29294 ffe4b5 c66f89 331f51','316970 9fdac9 fff7d9 70ae9f 093945']):
 a,b,c,d,e=map(rgb,p.split())
 sky=mix(a,b,y*1.9+x*.18)
 sky=mix(sky,c,np.exp(-((x-.71)**2+(y-.49)**2)*8))
 r=np.hypot((x-.71)*1.6,y-.42)
 sky=mix(sky,rgb('fffdf1'),.4*np.exp(-r*10)+(r<.061))
 for j in range(8):
  noise=sum(gaussian_filter1d(rng.normal(size=W),s)*s**.92 for s in [1,4,15,40,110])*.004
  line=.48+j*.067+noise+.066*np.sin(x*7+j*2.4)+.035*np.cos(x*16+j*4)
  t=y-line
  sky=np.where((t>0)[...,None],mix(mix(d,e,np.array(j/7)),c,.54*np.exp(-j*.42)+.32*np.sin(np.minimum(t*10,1.57))),sky)
 save(sky,i)
for i,p in enumerate(['0a2878 87d8ff dcfaff 0068cc','541678 ffadcb ffe9dc a75fcf','08334f 12b9be c8fff6 00667b']):
 a,b,c,d=map(rgb,p.split())
 img=mix(a,b,.35+x*.42-y*.33+.3*np.sin(x*5-y*3))
 for j in range(6):
  t=y-(.06+j*.173+.21*np.sin(x*4.8+.67*j+i)+.06*np.sin(x*9+j*.7))
  u=.5+.5*np.cos(6*x+j)
  layer=mix(mix(d,a,u),b,np.exp(-t*7)*(.47+.45*u))
  layer=mix(layer,c,np.exp(-t*45)*(.24+.6*u)+.38*np.exp(-np.maximum(t,0)*500))
  img=mix(img,layer,(t+.001)*500)
 save(img,i+3)

