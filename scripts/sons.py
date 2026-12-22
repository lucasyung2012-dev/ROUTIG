"""Compõe os efeitos sonoros do app (docs/SONS.md).

Uso: python3 scripts/sons.py PASTA, com PASTA/harp, PASTA/xylophone e PASTA/piano contendo os
pacotes tonejs-instrument-*-wav abertos (npm pack + tar).
"""
import numpy as np, wave, glob, os, re, subprocess, sys, tempfile
PASTA=sys.argv[1]; SAIDA=os.path.join(os.path.dirname(__file__),'..','src','assets','sounds'); TMP=tempfile.mkdtemp()
SR=44100; N={'C':0,'Cs':1,'D':2,'Ds':3,'E':4,'F':5,'Fs':6,'G':7,'Gs':8,'A':9,'As':10,'B':11}
def midi(s): m=re.match(r'([A-G]s?)(\d)',s); return N[m[1]]+12*(int(m[2])+1)
def load(inst):
    d={}
    for f in glob.glob(f'{PASTA}/{inst}/package/*.wav'):
        w=wave.open(f); x=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(float)/32768
        i=np.argmax(np.abs(x)>0.02*np.abs(x).max()); x=x[max(0,i-60):]
        n=min(60,len(x)); x[:n]*=np.linspace(0,1,n)
        d[midi(os.path.basename(f)[:-4])]=x/np.abs(x).max()
    return d
I={k:load(k) for k in ['harp','xylophone','piano']}
def lp(x,fc):
    X=np.fft.rfft(x,len(x)+4096); f=np.fft.rfftfreq(len(x)+4096,1/SR); return np.fft.irfft(X/np.sqrt(1+(f/fc)**4))[:len(x)]
def synth(n,vel,dur,bright):
    # Tecla digital quente: duas vozes levemente desafinadas, cada harmonico some no seu tempo, um grave por baixo e um toque de FM no ataque.
    f0=440*2**((midi(n)-69)/12); L=int(dur*SR); t=np.arange(L)/SR; x=np.zeros(L); g=np.random.default_rng(midi(n))
    for det,amp in ((-3.5,.5),(4,.5)):
        f=f0*2**(det/1200); ph=2*np.pi*f*t+.012*np.sin(2*np.pi*4.7*t+g.uniform(0,6))
        for h in range(1,13):
            if f*h>9000: break
            x+=amp*np.sin(h*ph+g.uniform(0,6))/h**(1.55-.25*vel)*np.exp(-t*(2.2+h*1.25)/max(.5,dur*.7))
    x+=.35*np.sin(2*np.pi*f0/2*t)*np.exp(-t*3/dur)
    x+=.22*vel*np.sin(2*np.pi*2*f0*t+1.6*np.exp(-t*30)*np.sin(2*np.pi*7*f0*t))*np.exp(-t*14)
    x[:200]*=np.sin(np.linspace(0,np.pi/2,200)); fo=int(.4*L); x[-fo:]*=np.cos(np.linspace(0,np.pi/2,fo))**2
    x=np.tanh(1.3*x/np.abs(x).max()); return lp(x,bright*(.5+.5*vel))*vel
def note(inst,n,vel,dur,bright):
    if inst=='synth': return synth(n,vel,dur,bright)
    m=midi(n); d=I[inst]; k=min(d,key=lambda q:abs(q-m)); r=2**((m-k)/12); x=d[k]
    if r!=1: x=np.interp(np.arange(0,len(x)-1,r),np.arange(len(x)),x)
    L=int(dur*SR); x=x[:L].copy(); f=min(len(x),int(min(.45*dur,.6)*SR)); x[-f:]*=np.cos(np.linspace(0,np.pi/2,f))**2
    return lp(x,bright*(.55+.45*vel))*vel
rng=np.random.default_rng(7)
def room(t,seed):
    g=np.random.default_rng(seed); n=int(t*SR); ir=g.standard_normal(n)*np.exp(-6.9*np.arange(n)/n); ir=lp(ir,3800); ir[:int(.012*SR)]=0; return ir/np.sqrt((ir**2).sum())
def render(ev,inst,bright=7000,rt=1.0,wet=.16):
    # ev: (tempo, nota, força, duração[, instrumento])
    end=max(e[0]+e[3] for e in ev)+rt; n=int(end*SR); out=np.zeros((2,n))
    for j,e in enumerate(ev):
        i=e[4] if len(e)>4 else inst; x=note(i,e[1],e[2]*rng.uniform(.95,1.03),e[3],BR[i]); p=int((e[0]+(rng.uniform(0,.006) if j else 0))*SR); x=x[:n-p]
        pan=(midi(e[1])-66)/60; a=np.pi/4*(1+max(-.5,min(.5,pan))); out[0,p:p+len(x)]+=x*np.cos(a); out[1,p:p+len(x)]+=x*np.sin(a)
    L=2**int(np.ceil(np.log2(2*n)))
    for c in (0,1): out[c]+=wet*np.fft.irfft(np.fft.rfft(out[c],L)*np.fft.rfft(room(rt,c+1),L))[:n]
    e=np.abs(out).max(0); last=len(e)-np.argmax(e[::-1]>e.max()*.002); return out[:,:last]
H='harp';X='xylophone';P='piano'
BR={H:8000,X:5200,P:5200,'synth':4600}
S={'mix':(X,None,.95,.15,{
 # Madeira: seca e curtinha, para poder repetir o dia inteiro.
 'toque':[(0,'G4',.3,.12)],
 # Digital: entrou na rota.
 'novo':[(0,'A4',.5,.22,'synth'),(.075,'E5',.65,.45,'synth')],
 # Harpa e piano: o sol nasce.
 'comecar':[(0,'D3',.5,1.8,P),(0,'D4',.55,1.4,H),(.11,'A4',.55,1.3,H),(.22,'D5',.6,1.2,H),(.33,'Fs5',.7,1.4,H)],
 'pausar':[(0,'Fs4',.5,.3,'synth'),(.12,'B3',.45,.6,'synth')],
 # Madeira batendo e a harpa abrindo em cima.
 'feito':[(0,'D5',.55,.3),(.08,'Fs5',.62,.3),(.16,'A5',.75,.6),(0,'D3',.35,.8,P),(.16,'D5',.35,1,H),(.24,'D6',.6,1.3,H)],
 'fim':[(0,'D2',.45,2.6,P),(0,'D4',.5,1.8,H),(.12,'Fs4',.5,1.8,H),(.24,'A4',.55,1.8,H),(.36,'D5',.6,1.6,H),(.62,'E5',.6,1.1,H),(.88,'A5',.7,1.3,H),(1.18,'D3',.5,2.2,P),(1.18,'Fs5',.6,2,H),(1.24,'A5',.6,2,H),(1.30,'D6',.75,2.1,H)],
 # Os tres juntos: harpa sobe, digital segura o acorde, madeira marca o ritmo.
 'chama':[(k*.05,n,.4+.03*k,1.4,H) for k,n in enumerate(['D4','Fs4','A4','B4','D5','Fs5','A5'])]+[(.42,'G3',.5,.7,'synth'),(.42,'B4',.38,.55,'synth'),(.42,'D5',.38,.55,'synth'),(.42,'B5',.6,.4),(.54,'A5',.5,.3),(.66,'B5',.55,.35),(.84,'D3',.6,1.9,'synth'),(.84,'D2',.4,2.4,P),(.84,'A4',.38,1.8,'synth'),(.84,'Fs5',.4,1.8,'synth'),(.84,'A5',.6,.5),(.94,'D6',.8,.9),(.96,'D6',.6,2,H),(1.08,'A5',.45,1.8,H),(1.20,'D6',.55,1.9,H)]})}
LV={'toque':-22,'novo':-11,'comecar':-9,'pausar':-13,'feito':-8,'fim':-6,'chama':-5}
for k,(inst,br,rt,wet,evs) in S.items():
    for ev,seq in evs.items():
        y=render(seq,inst,br,rt,wet); y*=10**(LV[ev]/20)/np.abs(y).max()
        f=int(.03*SR); y[:,-f:]*=np.linspace(1,0,f)
        w=wave.open(f'{TMP}/{ev}.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y,-1,1).T*32767).astype('<i2').tobytes()); w.close()
        subprocess.run(['ffmpeg','-y','-v','error','-i',f'{TMP}/{ev}.wav','-b:a','96k',f'{SAIDA}/{ev}.mp3'],check=True)
