"""Build the five fictional Word & Iron props and their gloved first-person poses.
Run in Blender 4.3 with 'blender -b -t 6 -P models/forge.py -- drifter'.
This produces pose renders in the current directory for sprite packing.
"""
import bpy, math, os, sys
from mathutils import Vector
from math import sin, cos, pi
args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
style=args[0] if args else 'drifter'
preview='check' in args
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.render.engine='CYCLES'
S.cycles.samples=3 if preview else 42
S.cycles.use_denoising=False
S.cycles.max_bounces=3
S.render.film_transparent=True
S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG'
S.render.image_settings.color_mode='RGBA'
S.render.image_settings.compression=15
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
S.world=bpy.data.worlds.new('Sky')
S.world.color=(.112,.136,.188)
def mat(name,c,m=.0,r=.42,t=0):
    a=bpy.data.materials.new(name)
    a.use_nodes=True
    tree=a.node_tree
    node=tree.nodes['Principled BSDF']
    node.inputs['Base Color'].default_value=(*c,1)
    node.inputs['Metallic'].default_value=m
    node.inputs['Roughness'].default_value=r
    if t:
        noise=tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=t
        noise.inputs['Detail'].default_value=4
        noise.inputs['Roughness'].default_value=.73
        bump=tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.27
        bump.inputs['Distance'].default_value=.012 if m else .036
        tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        tree.links.new(bump.outputs['Normal'],node.inputs['Normal'])
        mix=tree.nodes.new('ShaderNodeMixRGB')
        mix.inputs[1].default_value=(*[i*.3 for i in c],1)
        mix.inputs[2].default_value=(*[i*1.75 for i in c],1)
        tree.links.new(noise.outputs['Fac'],mix.inputs[0])
        tree.links.new(mix.outputs[0],node.inputs['Base Color'])
    return a
metal,trim,wood={
 'drifter':((.135,.15,.18),(.66,.37,.11),(.143,.043,.011)),
 'wayfarer':((.355,.395,.399),(.048,.135,.14),(.36,.26,.11)),
 'copper':((.42,.124,.045),(.86,.61,.29),(.071,.015,.008)),
 'midnight':((.039,.065,.1),(.63,.73,.82),(.026,.022,.033)),
 'sunburst':((.55,.271,.038),(.98,.82,.37),(.51,.39,.24))
}[style]
steel=mat('Engraved steel',metal,.93,.235,79)
gold=mat('Decorative filigree',trim,.82,.21)
shadow=mat('Blued recess',(.036,.038,.05),.75,.3)
walnut=mat('Grip',wood,.04,.33,13)
glove=mat('Russet suede',(.088,.03,.013),0,.56,90)
plam=mat('Creased leather',(.095,.033,.013),0,.44,58)
piping=mat('Leather piping',(.18,.07,.028),.06,.49)
thread=mat('Linen stitching',(.35,.185,.076),0,.66)
sleeve=mat('Dark denim',(.013,.023,.039),0,.72,100)
def put(o,material,bevel=0,smooth=True):
    o.data.materials.append(material)
    if smooth:
        for face in o.data.polygons: face.use_smooth=True
    if bevel:
        b=o.modifiers.new('Worn edges','BEVEL');b.width=bevel;b.segments=4;b.harden_normals=True
        o.modifiers.new('Normals','WEIGHTED_NORMAL')
    return o
def block(loc,dim,material,bevel=.036):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object;o.dimensions=dim
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return put(o,material,bevel)
def rod(a,b,r,m,n=36,bevel=.009):
    v=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=v.length,location=(Vector(a)+Vector(b))/2)
    o=bpy.context.object;o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
    return put(o,m,bevel)
def ring(y,z,r,m,w=.012):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=w,major_segments=48,minor_segments=8,location=(0,y,z),rotation=(pi/2,0,0))
    return put(bpy.context.object,m)
def orb(x,y,z,s,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,location=(x,y,z))
    o=bpy.context.object;o.scale=s;return put(o,m)
def line(points,r,m):
    data=bpy.data.curves.new('Trim','CURVE');data.dimensions='3D';data.bevel_depth=r;data.bevel_resolution=3
    spl=data.splines.new('POLY');spl.points.add(len(points)-1)
    for p,c in zip(spl.points,points):p.co=(*c,1)
    o=bpy.data.objects.new('Trim',data);S.collection.objects.link(o);o.data.materials.append(m)
    return o
def loft(name,sections,m,n=28,subdiv=2):
    verts=[];faces=[]
    for j,(x,y,z,w,d) in enumerate(sections):
        for i in range(n):
            a=i*2*pi/n
            verts.append((x+w*cos(a),y+d*sin(a),z))
            if j:
                k=(j-1)*n+i;l=(j-1)*n+(i+1)%n
                faces.append((k,l,l+n,k+n))
    faces += [tuple(range(n-1,-1,-1)),tuple(range(len(verts)-n,len(verts)))]
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);S.collection.objects.link(o);put(o,m)
    if subdiv:
        md=o.modifiers.new('Soft edge','SUBSURF');md.levels=subdiv;md.render_levels=subdiv
    return o
def tube(name,path,m,n=16):
    coords=[Vector(p[:3]) for p in path]
    verts=[];faces=[];base=Vector((0,0,1))
    for j,v in enumerate(coords):
        tangent=(coords[min(j+1,len(coords)-1)]-coords[max(j-1,0)]).normalized()
        side=tangent.cross(base).normalized();base=side.cross(tangent).normalized()
        for i in range(n):
            a=2*pi*i/n
            verts.append(v+path[j][3]*(side*cos(a)+base*sin(a)))
            if j:
                k=(j-1)*n+i;l=(j-1)*n+(i+1)%n
                faces.append((k,k+n,l+n,l))
    faces+=[tuple(range(n)),tuple(range(len(verts)-1,len(verts)-n-1,-1))]
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);S.collection.objects.link(o);put(o,m)
    md=o.modifiers.new('Smooth','SUBSURF');md.render_levels=2
    return o
# Deliberately theatrical exterior forms. All the pieces are solid decorative shells.
# A raised silhouette with a contoured inlaid grip, ornamental studs and inset panels.
L, barrel, sides, emblem = {
 'drifter':(2.46,.166,40,5), 'midnight':(2.93,.168,8,4),
 'wayfarer':(1.78,.19,36,6),'sunburst':(2.67,.19,10,8),'copper':(2.11,.185,12,5)
}[style]
ivory=mat('Bone',(.7,.48,.22),.06,.33,22)
accent=mat('Turquoise enamel',(.017,.233,.232),.51,.20)
ribbon=gold if style!='wayfarer' else accent
def badge(x,y,z,ry,rz,edges=6,material=gold,size=.006):
    line([(x,y+ry*sin(j*pi/edges)*(.51 if j%2 else 1),z+rz*cos(j*pi/edges)*(.51 if j%2 else 1)) for j in range(2*edges+1)],size,material)
def trim_plate(name,outline,x0,x1,material,b):
    verts=[(x,y,z) for x in (x0,x1) for y,z in outline]
    n=len(outline)
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    for i in range(n):faces.append((i,(i+1)%n,(i+1)%n+n,i+n))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);S.collection.objects.link(o)
    return put(o,material,b)
bend={'drifter':.015,'copper':.085,'midnight':.065,'sunburst':.05,'wayfarer':-.026}[style]
edge=[(-.48,-.195),(-.88,-.201),(-.981,-.27),(-1.007,-.346),(-.989,-.5),(-1.011,-.66),(-1.070,-.827),(-1.216,-1.112),(-1.366-bend,-1.375),(-1.382-bend,-1.462),(-1.352-bend,-1.54),(-1.252-bend,-1.563),(-.826,-1.514),(-.757,-1.477),(-.741,-1.422),(-.752,-1.272),(-.722,-1.075),(-.66,-.873),(-.589,-.70),(-.524,-.605),(-.433,-.558),(-.27,-.538),(-.253,-.303)]
trim_plate('Backstrap',edge,-.167,.167,steel,.033)
wooden=[(-.64,-.406),(-.826,-.403),(-.925,-.452),(-.956,-.704),(-1.008,-.862),(-1.15,-1.14),(-1.308-bend,-1.41),(-1.285-bend,-1.492),(-.824,-1.438),(-.799,-1.35),(-.78,-1.086),(-.707,-.84),(-.607,-.592)]
for k in (-1,1):
    x=.227*k
    trim_plate('Grip insert',wooden,min(x,.14*k),max(x,.14*k),walnut if style!='sunburst' else ivory,.038)
    inset=[(x*1.001,(y+.897)*.89-.897,(z+.846)*.88-.846) for y,z in wooden]
    line(inset+[inset[0]],.009,ribbon)
    for y,z,r in [(-.782,-.622,.073),(-1.025,-1.31,.048)]:
        rod((x,y,z),(x*1.06,y,z),r,ribbon,32,.004)
        rod((x*1.06,y,z),(x*1.075,y,z),r*.62,shadow,32,.002)
        line([(x*1.08,y-.33*r,z-.21*r),(x*1.08,y+.33*r,z+.21*r)],.004,gold)
    badge(x,-.908,-1.013,.075,.12,emblem,ribbon,.009)
    for j in range(6):
        line([(x,-1.134-j*.014,-1.328-j*.018),(x,-.993-j*.013,-1.21-j*.018)],.003,ribbon)
    for j in range(2):
        line([(x,-.893-y*.006-.024*j,-.74-y*.014) for y in range(10)],.003,shadow)
    block((k*.174,-.692,-.316),(.08,.46,.134),steel,.035)
    for j in range(6):orb(.218*k,-.83+.05*j,-.32,(.008,.012,.012),gold)
block((0,-.15,-.31),(.38,1.26,.26),steel,.09)
block((0,.40,-.025),(.43,.21,.68),steel,.045)
block((0,-.52,-.02),(.43,.26,.72),steel,.075)
rod((0,-.54,0),(0,.31,0),.377,steel,56,.032)
for y in [-.51,-.41,.2,.275]:ring(y,0,.375,gold if y!=-.41 else shadow,.01)
for i in range(9):
    a=2*pi*(i+.5)/9
    orb(.37*cos(a),-.10,.37*sin(a),(.014,.235,.063),shadow).rotation_euler[1]=-a
    for y in (-.35,.15):
        orb(.375*cos(a),y,.375*sin(a),(.016,.016,.016),gold)
rod((0,-.67,0),(0,-.52,0),.396,steel,52,.026)
ring(-.65,0,.37,gold)
block((0,-.05,.345),(.315,1.22,.15),steel,.04)
block((0,.135,.42),(.16,1.23,.055),shadow,.022)
rod((0,.44,.217),(0,L,.217),barrel,steel,sides,.019)
rod((0,.43,-.033),(0,L-.37,-.033),.074,shadow if style in ('midnight','sunburst') else steel,24,.013)
if style in ('midnight','wayfarer','sunburst'):
    block((0,L/2+.21,.021),(.188,L-.51,.218),steel,.042)
    block((0,L/2+.215,.392),(.124,L-.49,.059),shadow,.01)
if style in ('copper','sunburst'):
    rod((0,.51,.217),(0,.883,.217),barrel+.024,shadow,28,.009)
    for i in range(5):ring(.56+i*.067,.217,barrel+.023,ribbon,.009)
for y in (.558,.61,L-.11,L-.061):ring(y,.217,barrel+.001,ribbon,.009)
block((0,L-.162,.433),(.042,.194,.122),ribbon,.019)
for k in (-1,1):
    line([(k*barrel*.906,.66,.284),(k*barrel*.906,L-.13,.284)],.006,ribbon)
    for y in (-.52,.4):
        rod((k*.215,y,-.20),(k*.248,y,-.20),.038,ribbon)
    for i in range(12):
        t=i*.075
        line([(k*.159,-.46+t+j*.004,.35+.023*sin(j*pi/8)) for j in range(17)],.004,ribbon)
    line([(k*.15,-.65,.27),(k*.167,-.72,.02),(k*.098,-.775,-.23),(k*.041,-.814,-.28)],.012,ribbon)
    for j in range(2):
        line([(k*.203,-.566+.054*cos(.10*t),-.316+.05*sin(.10*t)-j*.079) for t in range(65)],.006,ribbon)
    if style in ('midnight','sunburst','copper'):
        block((k*.362,-.606,-.1),(.032,.145,.2),shadow,.018)
    if style in ('sunburst','drifter','wayfarer'):
        for i in range(12):
            line([(k*.194,-.39+i*.059+j*.002,-.392+.017*cos(pi*j/13)) for j in range(28)],.004,ribbon)
block((0,-.706,.13),(.28,.19,.52),steel,.065)
tube('Crest',[(0,-.7,.105,.096),(0,-.75,.29,.092),(0,-.72,.5,.082),(0,-.83,.56,.071),(0,-.995,.56,.053)],steel)
block((0,-.964,.56),(.195,.162,.054),gold,.022)
for j in range(4):rod((-.085,-1.02+.035*j,.584),(.085,-1.02+.035*j,.584),.009,shadow)
line([(0,-.116+.31*cos(a*pi/24),-.463+.245*sin(a*pi/24)) for a in range(49)],.035,gold)
line([(0,-.24+.14*sin(a*pi/22),-.35-a*.015) for a in range(17)],.034,shadow)
# Inlaid emblem and fine concentric scrolls on the back of the fictional prop.
rod((0,-.782,.111),(0,-.829,.111),.137,shadow,40)
for rr in [.123,.132]:ring(-.829,.11,rr,ribbon,.005)
line([(.111*sin(i*pi/emblem)*(.49 if i%2 else 1),-.838,.11+.111*cos(i*pi/emblem)*(.49 if i%2 else 1)) for i in range(emblem*2+1)],.009,ribbon)
orb(0,-.84,.11,(.024,.01,.024),accent if style!='drifter' else gold)
for k in (-1,1):
    for j in range(4):
        line([(k*(.234+.035*cos(i*.145)),-.68,.108-j*.075+.032*sin(i*.145)) for i in range(46)],.006,gold)
    for j in range(3):
        orb(k*.286,-.674,.16-j*.127,(.026,.012,.026),gold)
        orb(k*.286,-.686,.16-j*.127,(.014,.005,.014),shadow)
if style in ('copper','wayfarer','sunburst'):
    for j in range(7):
        ring(.075+j*.171,.217,.19 if j>=5 else .115,ribbon,.007)
bpy.ops.object.camera_add();cam=bpy.context.object;S.camera=cam
def position(p,look,lens):
    cam.location=p;cam.rotation_euler=(Vector(look)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens;cam.data.clip_start=.025
def soft(p,c,power,size):
    bpy.ops.object.light_add(type='AREA',location=p)
    o=bpy.context.object;o.data.energy=power;o.data.color=c;o.data.shape='DISK';o.data.size=size
    o.rotation_euler=(-Vector(p)).to_track_quat('-Z','Y').to_euler()
soft((-3,3,4),(1,.62,.285),850,2.4)
soft((-2,-3,5),(.75,.85,1),205,3.4)
soft((2,-1,1),(1,.66,.38),60,1.6)
soft((3,2,3),(1,.68,.38),300,2.0)
def render(label,w,h):
    S.render.resolution_x=w;S.render.resolution_y=h
    S.render.filepath=os.path.abspath(style+'-'+label+'.png')
    bpy.ops.render.render(write_still=True)
position((-9,-1.55,1.24),(0,(L-1.4)/2,-.502),min(71,243/(L+1.29)))
render('shop',920,486)
if 'shop' in args: sys.exit(0)
# Articulated gloved hand and wrist, brass studs and hand stitching.
loft('Cupped palm',[(.13,-1.39,-1.53,.15,.19),(.13,-1.24,-1.43,.332,.32),(.19,-1.05,-1.21,.36,.46),(.21,-.916,-.88,.32,.454),(.22,-.912,-.56,.285,.36),(.22,-.88,-.35,.239,.322),(.22,-.886,-.24,.163,.195),(.22,-.89,-.22,.075,.112)],glove)
for j in range(3):
    z=-.73-.228*j;y=-.381-.12*j;r=.154-.008*j
    tube('Gloved fingers',[(.385,y-.5,z-.06,r),(.47,y-.21,z-.004,r*1.16),(.394,y,z,r),(.23,y+.045,z+.03,r*1.15),(.04,y+.027,z+.04,r),(-.17,y-.002,z+.036,r*1.12),(-.237,y-.13,z+.037,r),(-.253,y-.244,z+.022,r*.97),(-.224,y-.319,z+.03,.061),(-.214,y-.329,z+.03,.008)],glove)
    line([(-.32,y-.052,z-.018),(-.363,y-.156,z-.028),(-.342,y-.231,z-.026)],.006,piping)
tube('First finger',[(.393,-.88,-.48,.174),(.44,-.48,-.436,.175),(.34,-.26,-.44,.15),(.24,-.1,-.45,.135),(.128,-.064,-.47,.13),(-.014,-.132,-.49,.116),(-.032,-.17,-.516,.025)],glove)
tube('Thumb',[(.18,-1.23,-1.14,.19),(.04,-1.28,-.95,.284),(-.126,-1.21,-.75,.271),(-.226,-1.16,-.58,.219),(-.279,-1.093,-.42,.178),(-.288,-.969,-.358,.183),(-.299,-.792,-.327,.160),(-.298,-.68,-.311,.105),(-.293,-.62,-.306,.015)],glove)
line([(-.381,-1.21,-.517),(-.412,-1.117,-.414),(-.44,-1.016,-.357),(-.44,-.889,-.327),(-.425,-.762,-.307),(-.373,-.659,-.298)],.012,plam)
for j in range(5):
    line([(-.424,-1.08+.06*j,-.365+.014*j),(-.426,-1.05+.06*j,-.36+.014*j)],.006,thread)
for j in range(3):
    line([(-.272,-1.365+.017*j,-.775+.047*j),(-.167,-1.43+.018*j,-.739+.047*j),(-.086,-1.445+.017*j,-.664+.041*j)],.011,plam)
tube('Sleeve',[(.84,-3.55,-3.4,.66),(.62,-2.45,-2.55,.61),(.47,-2.27,-2.32,.538),(.4,-2.12,-2.15,.592),(.339,-2.02,-2.02,.51),(.266,-1.916,-1.865,.545),(.236,-1.762,-1.77,.488),(.122,-1.39,-1.462,.427)],sleeve,36)
def cuff(t,r,h,m):
    a=Vector((.10,-1.195,-1.235));v=Vector((.255,-.711,-.68)).normalized()
    return rod(a+v*t,a+v*(t+h),r,m,48,.023)
cuff(.015,.408,.702,plam)
for i in range(4):cuff(.041+.18*i,.417,.042,piping)
cuff(.172,.428,.269,glove)
for t in (.2,.41):cuff(t,.433,.018,thread)
for j in range(3):orb(-.174+.051*j,-1.651-.136*j,-1.256-.135*j,(.058,.058,.058),gold)
# Seams along thumb and knuckles.
line([(.008,-1.52,-1.09),(-.16,-1.477,-.91),(-.264,-1.419,-.738),(-.335,-1.329,-.589),(-.39,-1.246,-.498),(-.424,-1.105,-.417),(-.443,-.997,-.37)],.009,piping)
for j in range(3):
    a=.054*j
    line([(.114+a,-1.396,-.873),(.147+a,-1.36,-.776),(.182+a,-1.326,-.679),(.195+a,-1.29,-.59)],.009,plam)
for t in (.02,.125,.50,.68):cuff(t,.422,.018,plam)
for t in range(11):
    x=-.289+t*.044
    line([(x,-1.627-.112*x,-1.385-.38*x),(x+.018,-1.627-.112*x,-1.386-.38*x)],.006,thread)
for i in range(3):
    ring(-.567-i*.032,0,.398,shadow,.004)
poses=[(-4.05,-5.65,1.30),(-3.25,-5.95,1.59),(-2.35,-6.3,1.84),(-1.48,-6.7,2.03),(-.63,-6.85,2.04)]
poses=[(Vector(poses[i//2])+Vector(poses[i//2+1]))/2 if i%2 else Vector(poses[i//2]) for i in range(9)]
for i,pos in enumerate(poses):
    if preview and i not in [0,3]:continue
    position(pos,(0,-.2,-.73),46)
    render(str(i),640 if preview else 720,640 if preview else 720)
