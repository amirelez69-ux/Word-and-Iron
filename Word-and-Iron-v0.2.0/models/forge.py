"""Build the four fictional Word & Iron props and their gloved first-person poses.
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
S.cycles.samples=3 if preview else 32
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
S.world.color=(.38,.44,.57)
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
        bump.inputs['Strength'].default_value=.48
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
 'drifter':((.155,.18,.21),(.66,.37,.11),(.16,.045,.012)),
 'copper':((.62,.2,.072),(.86,.61,.29),(.071,.015,.008)),
 'midnight':((.039,.065,.1),(.63,.73,.82),(.026,.022,.033)),
 'sunburst':((.86,.47,.084),(.98,.82,.37),(.51,.39,.24))
}[style]
steel=mat('Engraved steel',metal,.9,.235,57)
gold=mat('Decorative filigree',trim,.82,.21)
shadow=mat('Blued recess',(.036,.038,.05),.75,.3)
walnut=mat('Grip',wood,.04,.33,13)
glove=mat('Russet suede',(.194,.082,.038),0,.56,90)
plam=mat('Creased leather',(.095,.033,.013),0,.44,58)
piping=mat('Leather piping',(.33,.168,.066),.06,.49)
thread=mat('Linen stitching',(.61,.35,.14),0,.66)
sleeve=mat('Dark denim',(.028,.048,.062),0,.72,100)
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
loft('Curved grip',[(0,-1.12,-1.58,.21,.32),(0,-1.13,-1.57,.25,.38),(0,-1.1,-1.5,.26,.38),(0,-.87,-1.21,.21,.26),(0,-.72,-.84,.192,.24),(0,-.70,-.62,.20,.26),(0,-.75,-.35,.18,.28),(0,-.69,-.18,.19,.28)],walnut)
loft('Butt cap',[(0,-1.13,-1.62,.2,.36),(0,-1.13,-1.60,.26,.39),(0,-1.13,-1.55,.26,.39),(0,-1.13,-1.54,.2,.36)],gold)
for k in (-1,1):
    rod((k*.212,-.92,-1.2),(k*.24,-.92,-1.2),.071,gold)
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
rod((0,.44,.203),(0,2.55,.203),.203,steel,12,.018)
rod((0,.44,-.042),(0,2.17,-.042),.086,steel,24,.013)
for y in (.58,.65,2.38,2.47):ring(y,.203,.206,gold,.012)
block((0,2.36,.445),(.06,.2,.139),gold,.026)
for k in (-1,1):
    line([(k*.188,.675,.287),(k*.188,2.35,.287)],.009,gold)
    for y in (-.52,.4):
        rod((k*.22,y,-.20),(k*.241,y,-.20),.032,gold)
    for i in range(11):
        t=i*.078
        line([(k*.159,-.46+t+j*.004,.35+.023*sin(j*pi/8)) for j in range(17)],.004,gold)
    line([(k*.15,-.65,.27),(k*.167,-.72,.02),(k*.098,-.775,-.23),(k*.041,-.814,-.28)],.012,gold)
block((0,-.706,.13),(.28,.19,.52),steel,.065)
tube('Crest',[(0,-.7,.105,.096),(0,-.75,.29,.092),(0,-.72,.5,.082),(0,-.83,.56,.071),(0,-.995,.56,.053)],steel)
block((0,-.964,.56),(.195,.162,.054),gold,.022)
for j in range(4):rod((-.085,-1.02+.035*j,.584),(.085,-1.02+.035*j,.584),.009,shadow)
line([(0,-.116+.31*cos(a*pi/24),-.463+.245*sin(a*pi/24)) for a in range(49)],.035,gold)
line([(0,-.24+.14*sin(a*pi/22),-.35-a*.015) for a in range(17)],.034,shadow)
for k in (-1,1):
    for j in range(2):
        line([(k*.222,-.83-j*.07+.085*sin(i*.07),-1.05-i*.005) for i in range(83)],.008,gold)
    # Inlaid star on the shield.
    line([(k*.129*sin(i*pi/5)*(.50 if i%2 else 1),-.813,.104+.129*cos(i*pi/5)*(.5 if i%2 else 1)) for i in range(11)],.010,gold)
bpy.ops.object.camera_add();cam=bpy.context.object;S.camera=cam
def position(p,look,lens):
    cam.location=p;cam.rotation_euler=(Vector(look)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens;cam.data.clip_start=.025
def soft(p,c,power,size):
    bpy.ops.object.light_add(type='AREA',location=p)
    o=bpy.context.object;o.data.energy=power;o.data.color=c;o.data.shape='DISK';o.data.size=size
    o.rotation_euler=(-Vector(p)).to_track_quat('-Z','Y').to_euler()
soft((-3,3,4),(1,.62,.285),850,2.4)
soft((-2,-3,5),(.75,.85,1),300,3.4)
soft((2,-1,1),(1,.66,.38),120,1.6)
soft((3,2,3),(1,.68,.38),300,2.0)
def render(label,w,h):
    S.render.resolution_x=w;S.render.resolution_y=h
    S.render.filepath=os.path.abspath(style+'-'+label+'.png')
    bpy.ops.render.render(write_still=True)
position((-9,-1.0,1),(0,.50,-.49),64)
render('shop',680,360)
# Articulated gloved hand and wrist, brass studs and hand stitching.
loft('Cupped palm',[(.13,-1.39,-1.53,.15,.19),(.13,-1.24,-1.43,.332,.32),(.19,-1.05,-1.21,.36,.46),(.21,-.916,-.88,.32,.454),(.22,-.912,-.56,.285,.36),(.22,-.88,-.35,.239,.322),(.22,-.886,-.24,.163,.195),(.22,-.89,-.22,.075,.112)],glove)
for j in range(3):
    z=-.73-.228*j;y=-.381-.12*j;r=.137-.008*j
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
for i in range(3):
    ring(-.567-i*.032,0,.398,shadow,.004)
poses=[(-4.05,-5.65,1.30),(-3.25,-5.95,1.59),(-2.35,-6.3,1.84),(-1.48,-6.7,2.03),(-.63,-6.85,2.04)]
poses=[(Vector(poses[i//2])+Vector(poses[i//2+1]))/2 if i%2 else Vector(poses[i//2]) for i in range(9)]
for i,pos in enumerate(poses):
    if preview and i not in [0,3]:continue
    position(pos,(0,-.2,-.73),46)
    render(str(i),640 if preview else 720,640 if preview else 720)
