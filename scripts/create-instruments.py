"""Blender 5.x laboratory instruments. Each export has its own space and component QA.
Run with Blender --python-exit-code 1 --python scripts/create-instruments.py -- OUTPUT [GROUP].
The parameter geometry can also be checked outside Blender with --check.
"""
import json, math, sys
from collections import Counter
from pathlib import Path
from math import cos, sin, tau, pi, sqrt

# Material name, linear RGB, roughness, metalness, opacity
palette = {
    'Glass': ((.55,.83,.91),.095,0,.265), 'Edge': ((.32,.65,.73),.15,.06,.54),
    'Spirit': ((.55,.77,.81),.105,0,.47), 'Cream': ((.77,.72,.59),.29,.04,1),
    'Steel': ((.55,.62,.69),.24,.82,1), 'Black': ((.022,.035,.047),.52,.25,1),
    'Enamel': ((.025,.109,.142),.32,.2,1), 'Brass': ((.60,.32,.099),.3,.72,1),
    'Cord': ((.82,.745,.55),.86,0,1), 'Rubber': ((.36,.038,.045),.49,0,1),
    'Amber': ((.33,.109,.025),.13,0,.58), 'Red': ((.74,.047,.026),.25,0,1),
    'Ink': ((.05,.14,.174),.38,.04,1), 'Jade': ((.035,.34,.31),.23,0,.83),
    'Ochre': ((.95,.48,.087),.22,.03,.86), 'Sky': ((.064,.38,.69),.24,0,.85),
}

class PartSet:
    def __init__(self, name):
        self.name=name
        self.parts=[]
    def add(self,label,mat,v,f):
        if any(label==p[0] for p in self.parts):
            raise ValueError('Duplicate '+label)
        e=Counter((a,b) for face in f for a,b in zip(face,face[1:]+face[:1]))
        if any(a==b or count!=1 or e[b,a]!=1 for (a,b),count in e.items()):
            raise ValueError('Unpaired edge '+label)
        volume=0
        for face in f:
            a=v[face[0]]
            for i in range(1,len(face)-1):
                b,c=v[face[i]],v[face[i+1]]
                u=[b[j]-a[j] for j in range(3)]
                w=[c[j]-a[j] for j in range(3)]
                cross=[u[j-2]*w[j-1]-u[j-1]*w[j-2] for j in range(3)]
                if sum(x*x for x in cross)<1e-21:
                    raise ValueError('Degenerate '+label)
                volume+=sum(a[j]*cross[j] for j in range(3))/6
        if abs(volume)<1e-12: raise ValueError('Empty '+label)
        if volume<0: f=[face[::-1] for face in f]
        self.parts.append((label,mat,v,f))
    def lathe(self,label,mat,rows,x=0,y=0,n=48,closed=False,shape=None):
        v=[];f=[];rings=[]
        for r,z in rows:
            ring=[]
            for i in range(n if r else 1):
                a=tau*i/n
                p=(r*cos(a),r*sin(a),z)
                if shape: p=shape(*p)
                ring.append(len(v)); v.append((x+p[0],y+p[1],p[2]))
            rings.append(ring)
        for a,b in zip(rings,rings[1:]+(rings[:1] if closed else [])):
            for i in range(n):
                k=(i+1)%n
                if len(a)==1:face=(a[0],b[k],b[i])
                elif len(b)==1:face=(a[i],a[k],b[0])
                else:face=(a[i],a[k],b[k],b[i])
                f.append(face)
        self.add(label,mat,v,f)
    def ring(self,key,mat,x,y,z,ri,ro,h,n=36):
        b=min(.003,h*.22,(ro-ri)*.24)
        self.lathe(key,mat,[(ri+b,z),(ro-b,z),(ro,z+b),(ro,z+h-b),(ro-b,z+h),(ri+b,z+h),(ri,z+h-b),(ri,z+b)],x,y,n,True)
    def bar(self,key,mat,a,b,r,n=20):
        axis=[b[i]-a[i] for i in range(3)];length=sqrt(sum(k*k for k in axis));d=[k/length for k in axis]
        u=[0,d[2],-d[1]] if abs(d[0])<.8 else [-d[2],0,d[0]]
        norm=sqrt(sum(k*k for k in u));u=[k/norm for k in u]
        w=[d[i-2]*u[i-1]-d[i-1]*u[i-2] for i in range(3)]
        m=min(r*.23,length*.18)
        self.lathe(key,mat,[(0,0),(r-m,0),(r,m),(r,length-m),(r-m,length),(0,length)],n=n,
                   shape=lambda x,y,z:tuple(a[i]+d[i]*z+u[i]*x+w[i]*y for i in range(3)))
    def box(self,key,mat,x,y,z,w,d,h,b=.005):
        b=min(b,w*.23,d*.23,h*.23)
        v=[];f=[]
        for height,cut in [(z-h/2,b*.68),(z-h/2+b,0),(z+h/2-b,0),(z+h/2,b*.68)]:
            p=w/2-cut;q=d/2-cut;rr=b-cut*.55
            for a,c in [(p-rr,q),(-p+rr,q),(-p,q-rr),(-p,-q+rr),(-p+rr,-q),(p-rr,-q),(p,-q+rr),(p,q-rr)]:
                v.append((a+x,c+y,height))
        for i in range(8):
            j=(i+1)%8
            for k in [0,8,16]: f.append((k+i,k+j,k+j+8,k+i+8))
            for end,z0,flip in [(32,0,True),(33,24,False)]:
                p=(end,z0+i,z0+j); f.append(p[::-1] if flip else p)
        v.extend([(x,y,z-h/2),(x,y,z+h/2)])
        self.add(key,mat,v,f)
    def bounds(self):
        cols=list(zip(*(pt for _,_,v,_ in self.parts for pt in v)))
        return [[min(c),max(c)] for c in cols]


def lamp():
    a=PartSet('SpiritLamp'); x=-.114
    a.lathe('LampReservoir','Glass',[(0,.009),(.128,.009),(.146,0),(.174,0),(.19,.006),(.199,.017),(.203,.039),(.203,.194),(.202,.224),(.197,.245),(.185,.265),(.151,.284),(.099,.307),(.086,.321),(.083,.338),(.083,.391),(.089,.398),(.089,.406),(.08,.413),(.064,.413),(.06,.407),(.06,.333),(.071,.302),(.133,.273),(.171,.247),(.184,.213),(.184,.056),(.179,.038),(.147,.03),(0,.03)],x,n=64)
    a.lathe('LampSpirit','Spirit',[(0,.032),(.142,.032),(.176,.04),(.182,.058),(.182,.172),(.18,.178),(.173,.173),(0,.173)],x)
    a.ring('LampFoot','Edge',x,0,.002,.147,.18,.012)
    a.ring('BurnerBand','Steel',x,0,.353,.081,.094,.049)
    a.ring('BurnerCrimp','Brass',x,0,.368,.093,.096,.008)
    a.lathe('PorcelainStop','Cream',[(.022,.391),(.056,.391),(.067,.41),(.079,.415),(.079,.43),(.07,.437),(.043,.443),(.036,.467),(.023,.467)],x,closed=True)
    a.ring('Ferrule','Steel',x,0,.454,.019,.034,.035)
    a.lathe('CottonWick','Cord',[(0,.061),(.014,.067),(.016,.47),(.018,.501),(.018,.529),(.014,.535),(0,.535)],x,n=28)
    for j in range(5):
        t=tau*j/5
        a.bar('Fibre'+str(j),'Black',(x+.012*cos(t),.012*sin(t),.519),(x+.014*cos(t),.014*sin(t),.54-j*.001),.005,9)
    # Anchor the cap's outside edge to x=.317 so normalization preserves wick x=-.114.
    a.lathe('Snuffer','Steel',[(0,.19),(.018,.19),(.025,.184),(.056,.177),(.076,.162),(.084,.151),(.09,.125),(.102,.024),(.109,.021),(.113,.014),(.113,.006),(.108,0),(.092,0),(.083,.069),(.072,.143),(.049,.163),(0,.174)],.204)
    a.ring('CapTrim','Brass',.204,0,.026,.098,.104,.009)
    a.bar('CapButton','Enamel',(.204,0,.183),(.204,0,.212),.025)
    return a


def stand():
    a=PartSet('RetortStand')
    a.box('BaseCast','Enamel',0,0,.074,.7,.62,.1,.027)
    a.box('BaseStep','Black',0,0,.035,.66,.574,.031,.013)
    for i in [-1,1]:
        for j in [-1,1]:
            x=i*.27;y=j*.221
            a.bar('Pad%d%d'%(i,j),'Black',(x,y,0),(x,y,.032),.042)
            a.bar('Stud%d%d'%(i,j),'Steel',(x,y,.121),(x,y,.134),.022,6)
    x=-.18;y=.095
    a.bar('Upright','Steel',(x,y,.11),(x,y,1.70),.032,36)
    a.ring('Socket','Enamel',x,y,.119,.031,.082,.097)
    for i in range(3):a.ring('Heel%d'%i,'Brass',x,y,.18+i*.009,.081,.084,.005)
    a.ring('Boss','Enamel',x,y,1.115,.031,.076,.13)
    a.bar('CrossArm','Steel',(x,y,1.18),(.176,y,1.18),.022)
    a.bar('Adjuster','Brass',(x,y,1.18),(x,-.067,1.18),.019)
    a.bar('Wing','Black',(x-.062,-.071,1.18),(x+.062,-.071,1.18),.024)
    a.ring('SupportRing','Steel',.18,0,1.166,.126,.156,.028)
    a.ring('Insulator','Cream',.18,0,1.185,.124,.15,.015)
    a.box('Nameplate','Brass',0,-.311,.074,.184,.008,.041)
    return a


def tripod():
    a=PartSet('Tripod')
    # The apparatus places the tripod 0.11 behind the vessel centre.
    a.ring('TopRing','Black',0,-.11,.749,.298,.337,.052,60)
    a.ring('GauzeRim','Steel',0,-.11,.789,.294,.339,.021,60)
    for i in range(3):
        t=pi/2+i*tau/3; x,y=cos(t),sin(t)
        a.bar('Leg%d'%i,'Steel',(.384*x,.384*y-.11,.023),(.316*x,.316*y-.11,.771),.023)
        a.bar('Shoe%d'%i,'Black',(.384*x,.384*y-.11,0),(.384*x,.384*y-.11,.052),.031)
        a.bar('Boss%d'%i,'Black',(.316*x,.316*y-.11,.692),(.316*x,.316*y-.11,.762),.032)
    for i in range(-7,8):
        q=i*.039; e=sqrt(.30**2-q*q)
        a.bar('Weft%d'%i,'Steel',(-e,q-.11,.806),(e,q-.11,.806),.0038,6)
        a.bar('Warp%d'%i,'Steel',(q,-e-.11,.799),(q,e-.11,.799),.0038,6)
    a.lathe('CeramicCentre','Cream',[(0,.795),(.126,.795),(.137,.798),(.137,.806),(.131,.81),(0,.81)])
    return a


def dropper():
    a=PartSet('Dropper')
    a.lathe('Pipette','Glass',[(.006,0),(.01,0),(.012,.021),(.018,.068),(.027,.105),(.03,.118),(.03,.518),(.034,.527),(.034,.537),(.021,.537),(.021,.122),(.017,.108),(.009,.065)],n=36,closed=True)
    a.lathe('PipetteCharge','Sky',[(0,.012),(.005,.012),(.007,.063),(.015,.11),(.019,.124),(.019,.247),(.016,.25),(0,.248)],n=20)
    for i in range(6):a.ring('Dose%d'%i,'Ink',0,0,.144+i*.053,.0298,.0308,.0038 if i%2 else .006,24)
    a.lathe('SqueezeBulb','Rubber',[(0,.53),(.039,.53),(.041,.55),(.046,.564),(.061,.58),(.075,.611),(.077,.65),(.072,.683),(.063,.698),(.05,.709),(.026,.718),(0,.72)])
    a.ring('RubberMouth','Rubber',0,0,.505,.028,.048,.045)
    a.ring('BulbLip','Black',0,0,.511,.047,.05,.007)
    return a


def thermometer():
    a=PartSet('Thermometer')
    a.lathe('Capillary','Glass',[(0,0),(.014,.004),(.02,.016),(.02,.061),(.014,.072),(.014,.798),(.013,.813),(.009,.818),(0,.82)],n=28)
    a.bar('Bulb','Red',(0,0,.006),(0,0,.06),.015)
    a.bar('Column','Red',(0,-.006,.051),(0,-.006,.443),.004,12)
    a.box('ScaleBack','Cream',0,.004,.431,.023,.006,.716,.002)
    for i in range(31):
        a.box('Scale%d'%i,'Ink',.005,-.013,.101+.022*i,.02 if i%5==0 else .01,.002,.003,.0004)
    a.ring('SafetyBand','Enamel',0,0,.762,.013,.016,.028)
    return a


def rack():
    a=PartSet('ReagentRack')
    a.box('Foot','Enamel',0,0,.023,1.10,.395,.046,.014)
    a.box('Shelf','Steel',0,0,.056,1.08,.377,.024,.008)
    for i in [-1,1]:
        a.box('Post%d'%i,'Enamel',i*.524,0,.133,.041,.373,.188,.012)
        a.bar('Rail%d'%i,'Steel',(-.524,i*.169,.15),(.524,i*.169,.15),.012)
    for i,col in enumerate(['Ochre','Jade','Sky']):
        x=(i-1)*.331;t=str(i)
        a.lathe('Bottle'+t,'Amber' if i==0 else 'Glass',[(0,.067),(.108,.067),(.12,.073),(.125,.089),(.125,.256),(.119,.277),(.097,.29),(.065,.306),(.06,.32),(.061,.365),(.046,.366),(.046,.314),(.055,.298),(.109,.266),(.114,.25),(.114,.099),(.103,.083),(0,.083)],x,n=36)
        a.lathe('Stock'+t,col,[(0,.085),(.102,.085),(.111,.105),(.111,.231-i*.019),(0,.231-i*.019)],x,n=28)
        a.bar('Lid'+t,'Black',(x,0,.337),(x,0,.42),.078,32)
        for j in range(3):a.ring('Grip'+t+str(j),'Enamel',x,0,.352+.018*j,.077,.08,.008,28)
        a.box('Label'+t,'Cream',x,-.125,.209,.17,.01,.101,.003)
        a.box('Stripe'+t,col,x,-.132,.243,.159,.006,.014,.002)
        for j in range(i+1):a.box('Index'+t+str(j),'Ink',x+(j-i*.5)*.03,-.132,.198,.012,.005,.036,.001)
    return a


def spoon():
    a=PartSet('MicroSpoon')
    a.lathe('DishedSteel','Steel',[(0,0),(.02,.002),(.04,.009),(.058,.023),(.065,.038),(.063,.044),(.058,.043),(.05,.031),(.038,.021),(.019,.013),(0,.011)],n=44,shape=lambda x,y,z:(x*.107/.065,y,z))
    a.bar('Tang','Steel',(.086,0,.031),(.564,0,.102),.016,18)
    a.bar('Grip','Enamel',(.433,0,.084),(.763,0,.123),.027,22)
    a.bar('Band','Brass',(.451,0,.086),(.473,0,.089),.028,22)
    return a


def jar():
    a=PartSet('DoseJar')
    a.lathe('StorageGlass','Amber',[(0,.004),(.155,.004),(.17,0),(.183,0),(.192,.012),(.196,.024),(.196,.273),(.191,.287),(.167,.306),(.163,.321),(.163,.363),(.174,.371),(.174,.386),(.17,.394),(.151,.394),(.147,.386),(.147,.314),(.153,.298),(.18,.272),(.18,.039),(.173,.024),(0,.024)],n=56)
    for i in range(3):a.ring('Thread%d'%i,'Edge',0,0,.319+.014*i,.162,.17,.007)
    a.ring('EnamelLabel','Cream',0,0,.095,.195,.198,.143,56)
    a.ring('IdentityBand','Jade',0,0,.212,.197,.199,.018,56)
    for i in range(3):a.box('Detail%d'%i,'Ink',0,-.199,.175-.02*i,.081-.014*i,.003,.005,.0006)
    return a


def rod():
    a=PartSet('GlassRod')
    a.lathe('AnnealedRod','Glass',[(0,0),(.009,.002),(.016,.006),(.022,.015),(.023,.023),(.023,1.297),(.022,1.305),(.016,1.314),(.009,1.318),(0,1.32)],n=28)
    a.ring('RodMarker','Edge',0,0,1.152,.0228,.0239,.018,28)
    return a


def conduit():
    a=PartSet('Conduit'); v=[];f=[]; n=24; steps=48
    for radius in [.026,.017]:
        for j in range(steps+1):
            t=pi*j/steps; slope=math.atan2(.199*pi*cos(t),1.04)
            for i in range(n):
                phi=tau*i/n
                v.append((-.52+1.04*j/steps-radius*sin(slope)*sin(phi),radius*cos(phi),.026+.199*sin(t)+radius*cos(slope)*sin(phi)))
    offset=(steps+1)*n
    for i in range(n):
        k=(i+1)%n
        for j in range(steps):
            b=j*n; q=(b+i,b+k,b+k+n,b+i+n)
            f.extend([q,tuple(offset+l for l in q[::-1])])
        h=steps*n
        f.extend([(k,i,offset+i,offset+k),(h+i,h+k,h+k+offset,h+i+offset)])
    a.add('OpenBore','Edge',v,f)
    return a


batches={'heat':[lamp,tripod,stand],'dosing':[dropper,spoon,jar],'accessories':[rod,thermometer,rack,conduit]}


def check(a):
    v=sum(len(p[2]) for p in a.parts)
    t=sum(len(f)-2 for p in a.parts for f in p[3])
    return {'vertices':v,'triangles':t,'bounds':a.bounds(),'parts':len(a.parts)}


def bake(a,root):
    import bpy,bmesh
    folder=Path(root);folder.mkdir(parents=True,exist_ok=True)
    dest=folder/('studio-'+a.name.lower())
    if any(folder.glob(dest.name+'.*')): raise FileExistsError(str(dest))
    saved=bpy.context.window.scene if bpy.context.window else None
    try:
        scene=bpy.data.scenes.new('Review '+a.name)
        if saved: bpy.context.window.scene=scene
        mats={};stats=check(a);stats['objectNames']=[]
        for name,mat,vertices,faces in a.parts:
            mesh=bpy.data.meshes.new(name+'Surface')
            mesh.from_pydata(vertices,[],faces);mesh.update()
            if mesh.validate():raise ValueError('Invalid '+name)
            bm=bmesh.new();bm.from_mesh(mesh);bm.normal_update()
            if bm.calc_volume(signed=True)<=0 or any(not e.is_manifold or not e.is_contiguous for e in bm.edges):raise ValueError('Winding '+name)
            if any(f.calc_area()<1e-12 for f in bm.faces):raise ValueError('Tiny face '+name)
            for face in bm.faces:face.smooth=True
            for edge in bm.edges:edge.smooth=edge.calc_face_angle(0)<.62
            bm.to_mesh(mesh);bm.free();mesh.update()
            ob=bpy.data.objects.new(name,mesh);scene.collection.objects.link(ob);stats['objectNames'].append(ob.name)
            if mat not in mats:
                rgb,rough,metal,alpha=palette[mat];m=bpy.data.materials.new('Studio'+mat);m.use_nodes=True
                m.diffuse_color=(*rgb,alpha)
                p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
                for key,value in [('Base Color',(*rgb,1)),('Alpha',alpha),('Metallic',metal),('Roughness',rough),('IOR',1.47)]:p.inputs[key].default_value=value
                mats[mat]=m
            mesh.materials.append(mats[mat])
        with bpy.context.temp_override(scene=scene,view_layer=scene.view_layers[0]):
            bpy.context.view_layer.update()
            bpy.data.libraries.write(str(dest.with_suffix('.blend')),{scene},compress=True)
            r=bpy.ops.export_scene.gltf(filepath=str(dest.with_suffix('.glb')),export_format='GLB',use_active_scene=True,export_apply=True,export_yup=True,export_normals=True,export_animations=False,export_cameras=False,export_lights=False,export_texcoords=False)
            if 'FINISHED' not in r:raise RuntimeError(str(r))
            stats['scene']=scene.name;stats['manifold']=True
            dest.with_suffix('.json').write_text(json.dumps(stats,indent=2),encoding='utf8')
        return [a.name,scene.name,stats['triangles']]
    finally:
        if saved:bpy.context.window.scene=saved


def export(directory,group):
    result=[bake(factory(),directory) for factory in batches[group]]
    print('KIT_READY',json.dumps(result))


if __name__=='__main__':
    if '--' in sys.argv:export(*sys.argv[sys.argv.index('--')+1:])
    else:print(json.dumps({a.name:check(a) for group in batches.values() for factory in group for a in [factory()]}))
