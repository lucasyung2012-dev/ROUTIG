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
def arp(t0,passo,notas,f,dur,inst,cresce=.03): return [(t0+k*passo,n,f+cresce*k,dur,inst) for k,n in enumerate(notas)]
Y='synth'
# Tres versoes de cada momento: mesma ideia e mesmo tom, melodia diferente. O app nunca repete a ultima.
S={

 # Abas: uma corda ou tecla curtinha, seis notas do mesmo acorde. Andar pelo app vira uma melodia.
 # Depois, os botoes. Madeira: seca e curtinha, para poder repetir o dia inteiro.
 'aba':[
  [(0,'D5',.5,.5,H)],[(0,'Fs5',.5,.5,H)],[(0,'A4',.5,.3,Y),(.05,'D5',.4,.3,Y)],
  [(0,'B4',.5,.5,H),(.06,'D5',.4,.45,H)],[(0,'E5',.5,.28,Y)],[(0,'A5',.45,.45,H)]],
 'toque':[[(0,'G4',.3,.12)],[(0,'A4',.28,.11)],[(0,'E4',.3,.13)]],
 # Digital: entrou na rota.
 'novo':[
  [(0,'A4',.5,.22,Y),(.075,'E5',.65,.45,Y)],
  [(0,'D5',.5,.18,Y),(.07,'B4',.5,.18,Y),(.14,'Fs5',.65,.45,Y)],
  [(0,'Fs4',.5,.3,Y),(0,'A4',.4,.3,Y),(.1,'D5',.62,.5,Y)]],
 # Harpa e piano: o sol nasce.
 'comecar':[
  [(0,'D3',.5,1.8,P)]+arp(0,.11,['D4','A4','D5','Fs5'],.55,1.4,H,.05),
  [(0,'G3',.5,1.8,P)]+arp(0,.1,['G4','B4','D5','A5'],.52,1.4,H,.05),
  [(0,'B2',.5,1.8,P)]+arp(0,.12,['Fs4','B4','E5'],.55,1.3,H,.05)+[(.4,'D5',.6,1.3,H)]],
 'pausar':[
  [(0,'Fs4',.5,.3,Y),(.12,'B3',.45,.6,Y)],
  [(0,'A4',.48,.25,Y),(.11,'E4',.45,.6,Y)],
  [(0,'D4',.5,.6,Y),(0,'G4',.36,.35,Y),(.14,'A3',.42,.55,Y)]],
 # Madeira batendo e a harpa abrindo em cima.
 'feito':[
  [(0,'D5',.55,.3),(.08,'Fs5',.62,.3),(.16,'A5',.75,.6),(0,'D3',.35,.8,P),(.16,'D5',.35,1,H),(.24,'D6',.6,1.3,H)],
  [(0,'A5',.6,.3),(.1,'B5',.6,.3),(.2,'D6',.75,.6),(0,'G3',.35,.9,P),(.2,'G4',.35,1.1,H),(.28,'B5',.55,1.3,H)],
  [(0,'Fs5',.6,.3),(.13,'Fs5',.5,.25),(.21,'A5',.72,.6),(0,'B2',.35,.9,P),(.21,'Fs4',.35,1.1,H),(.27,'B4',.4,1.1,H),(.33,'A5',.55,1.3,H)]],
 'fim':[
  [(0,'D2',.45,2.6,P)]+arp(0,.12,['D4','Fs4','A4','D5'],.5,1.8,H)+[(.62,'E5',.6,1.1,H),(.88,'A5',.7,1.3,H),(1.18,'D3',.5,2.2,P),(1.18,'Fs5',.6,2,H),(1.24,'A5',.6,2,H),(1.30,'D6',.75,2.1,H)],
  [(0,'G2',.45,2.4,P)]+arp(0,.13,['G4','B4','D5','Fs5'],.5,1.7,H)+[(.7,'E5',.62,1.2,H),(1.0,'A2',.45,1.2,P),(1.0,'Cs5',.55,1.1,H),(1.32,'D3',.5,2.2,P),(1.32,'D5',.6,2,H),(1.38,'Fs5',.6,2,H),(1.44,'A5',.7,2.1,H)],
  [(0,'B2',.45,2.2,P),(0,'B4',.55,1.5,H),(.22,'D5',.55,1.5,H),(.44,'Fs5',.62,1.5,H),(.8,'G2',.45,1.8,P),(.8,'G5',.62,1.3,H),(1.02,'Fs5',.55,1.2,H),(1.3,'D3',.5,2.2,P)]+arp(1.3,.05,['A4','D5','E5','A5'],.55,2,H)],
 # Os tres juntos: harpa sobe, digital segura o acorde, madeira marca o ritmo.
 'chama':[
  arp(0,.05,['D4','Fs4','A4','B4','D5','Fs5','A5'],.4,1.4,H)+[(.42,'G3',.5,.7,Y),(.42,'B4',.38,.55,Y),(.42,'D5',.38,.55,Y),(.42,'B5',.6,.4),(.54,'A5',.5,.3),(.66,'B5',.55,.35),(.84,'D3',.6,1.9,Y),(.84,'D2',.4,2.4,P),(.84,'A4',.38,1.8,Y),(.84,'Fs5',.4,1.8,Y),(.84,'A5',.6,.5),(.94,'D6',.8,.9),(.96,'D6',.6,2,H),(1.08,'A5',.45,1.8,H),(1.20,'D6',.55,1.9,H)],
  [(0,'B2',.5,.5,Y),(0,'Fs5',.6,.3),(.12,'Fs5',.5,.25),(.24,'A5',.65,.35),(0,'D4',.36,.45,Y),(.4,'G3',.5,.5,Y),(.4,'B4',.38,.45,Y),(.4,'B5',.6,.3),(.52,'A5',.5,.3)]+arp(.6,.045,['A4','B4','D5','E5','Fs5','A5'],.4,1.4,H)+[(.9,'D3',.6,1.9,Y),(.9,'D2',.4,2.4,P),(.9,'Fs4',.38,1.8,Y),(.9,'A4',.38,1.8,Y),(.9,'D6',.8,.9),(.92,'D6',.6,2,H),(1.1,'Fs5',.5,1.8,H)],
  arp(0,.06,['G3','D4','G4','B4','D5'],.42,1.4,H)+[(0,'G2',.45,1.2,P),(.36,'A3',.5,.6,Y),(.36,'E4',.36,.5,Y),(.36,'Cs5',.36,.5,Y),(.36,'A5',.62,.3),(.46,'B5',.5,.3),(.56,'Cs5',.5,.3),(.76,'D3',.6,2,Y),(.76,'D2',.4,2.4,P),(.76,'Fs4',.36,1.8,Y),(.76,'D5',.4,1.8,Y),(.76,'Fs5',.7,.5),(.88,'A5',.7,.5),(1.0,'D6',.85,.9)]+arp(.8,.09,['A4','D5','Fs5','A5','D6'],.42,1.9,H)]}
LV={'aba':-21,'toque':-22,'novo':-11,'comecar':-9,'pausar':-13,'feito':-8,'fim':-6,'chama':-5}
for ev,versoes in S.items():
    for v,seq in enumerate(versoes,1):
        y=render(seq,X,None,.95,.15); y*=10**(LV[ev]/20)/np.abs(y).max()
        f=int(.03*SR); y[:,-f:]*=np.linspace(1,0,f)
        w=wave.open(f'{TMP}/x.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y,-1,1).T*32767).astype('<i2').tobytes()); w.close()
        subprocess.run(['ffmpeg','-y','-v','error','-i',f'{TMP}/x.wav','-b:a','80k',f'{SAIDA}/{ev}-{v}.mp3'],check=True)
        print(f'{ev}-{v} {y.shape[1]/SR:.1f}s')
