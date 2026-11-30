"""Independent narrow analytical oracle. Not the production engine or a field test."""
import json, math, itertools, pathlib
from fractions import Fraction as F
from collections import Counter
results=[]
def check(name,got,want):
    ok= math.isclose(got,want,rel_tol=1e-8,abs_tol=1e-8) if isinstance(got,float) and isinstance(want,(float,int)) else got==want
    results.append({'id':name,'actual':got,'expected':want,'pass':ok})
def window(x,w):
    if x[1]<w[0] or x[0]>w[1]:return 'FAIL'
    if x[0]>=w[0] and x[1]<=w[1]:return 'PASS'
    return 'OVERLAP'
def fall(u,d):return u[0]-d[1],u[1]-d[0]
def grade(f,h):
    assert h[0]>0
    vals=[a/b for a,b in itertools.product(f,h)];return min(vals),max(vals)
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def norm(a):return math.sqrt(dot(a,a))
def angle(a,b):return math.degrees(math.acos(max(-1,min(1,dot(a,b)/(norm(a)*norm(b))))))
def fit(r,R,offset,angle_deg):
    a=r/abs(math.cos(math.radians(angle_deg)));b=r
    if offset+a<=R:return 'PASS'
    if max(a,offset+b)>R:return 'FAIL'
    return 'UNKNOWN'
def match(edges,required_ports=()):
    out=[]
    for bits in itertools.product((0,1),repeat=len(edges)):
        used=[p for e,b in zip(edges,bits) if b for p in e];c=Counter(used)
        if max(c.values(),default=0)<=1 and all(c[p]==1 for p in required_ports):out.append(tuple(e for e,b in zip(edges,bits) if b))
    return out
# Exact rational fixtures for scalar bounds, independent analytic values.
check('01 reverse fall',window(fall((F('96.99'),F('97.01')),(F('97.05'),F('97.07'))),(0,math.inf)),'FAIL')
check('02 uncertain fall',window(fall((F('96.99'),F('97.01')),(F('96.98'),F('97.00'))),(0,math.inf)),'OVERLAP')
check('03 low slope',window(grade((F('.15'),F('.15')),(60,60)),(F('.005'),F('.02'))),'FAIL')
check('04 viable slope',window(grade((F('.6'),F('.6')),(60,60)),(F('.005'),F('.02'))),'PASS')
check('05 boundary overlap',window(grade((F('.29'),F('.31')),(60,60)),(F('.005'),F('.02'))),'OVERLAP')
check('06 variable horizontal length',window(grade((F('.6'),F('.6')),(60,150)),(F('.005'),F('.02'))),'OVERLAP')
check('07 negative fall corners',tuple(map(float,grade((-2,-1),(10,20)))),(-.2,-.05))
check('08 source axis east',angle((1,0,0),(1,0,0)),0)
check('09 receiving outward west',angle((-1,0,0),(-1,0,0)),0)
check('10 reversed receiver',angle((1,0,0),(-1,0,0)),180)
# Cylindrical case x^2-20x+99=0; independent known roots 9,11.
A,B,C=1,-20,99; roots=((-B-math.sqrt(B*B-4*A*C))/(2*A),(-B+math.sqrt(B*B-4*A*C))/(2*A))
check('11 cylinder side roots',roots,(9,11))
check('12 finite wall z miss',0<=5<=4,False)
check('13 normal aperture fail',fit(.125,.25,.15,0),'FAIL')
check('14 oblique 30 degree pass',fit(.125,.25,.02,30),'PASS')
check('15 oblique 65 degree fail',fit(.125,.25,.02,65),'FAIL')
check('16 oblique ambiguous sufficient bounds',fit(.125,.25,.08,50),'UNKNOWN')
check('17 cover',100-97.3,2.7)
check('18 curvature radius rounded to .01 m',round(6/(2*math.sin(math.radians(2.5)/2)),2),137.52)
check('19 open scope matching',len(match([('A','B')])),2)
check('20 closure matching',len(match([('A','B')],['A'])),1)
check('21 two incompatible edges',len(match([('A','B'),('A','C')],['A'])),2)
check('22 common edge despite unrelated ambiguity',all(('A','B') in s for s in match([('A','B'),('C','D'),('C','E')],['A','C'])),True)
check('23 conclusive reduction',7-max(2,5),2)
check('24 overall reduction',7-max(2,5,7),0)
check('25 guaranteed volume reduction',10-max(3,8),2)
check('26 shared covariance cancellation',.05**2+.05**2-2*.05**2,0)
S=1.135/87.5; v=(.2/4)**(2/3)*math.sqrt(S)/.013; tau=1000*9.81*.2/4*S
# Expected narrow intervals independently rounded to 3 decimals, not exact-value claims.
check('27 Manning velocity rounded',round(v,3),1.189)
check('28 shear rounded',round(tau,3),6.362)
check('29 candidate score lower',100*3/5,60)
check('30 candidate score upper',100*(3+2)/5,100)
# JSON tuples serialize as arrays; no external dependencies.
p=pathlib.Path(__file__).with_name('REFERENCE_CHECK_RESULTS.json');p.write_text(json.dumps({'type':'ANALYTICAL_PRIMITIVES_ONLY','count':len(results),'passed':sum(r['pass'] for r in results),'results':results},indent=2))
for r in results:
    if not r['pass']: print('FAIL',r)
print(f"{sum(r['pass'] for r in results)}/{len(results)} analytical checks passed")
raise SystemExit(0 if all(r['pass'] for r in results) else 1)
