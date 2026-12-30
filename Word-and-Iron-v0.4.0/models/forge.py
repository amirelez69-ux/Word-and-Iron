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
S.cycles.samples=6 if preview else 48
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
 'wayfarer':((.355,.395,.399),(.048,.135,.14),(.39,.22,.086)),
 'copper':((.42,.124,.045),(.86,.61,.29),(.168,.034,.015)),
 'midnight':((.063,.114,.18),(.63,.73,.82),(.034,.019,.015)),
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
 'drifter':(2.54,.139,40,5), 'midnight':(3.12,.141,8,4),
 'wayfarer':(1.57,.153,36,6),'sunburst':(2.81,.142,10,8),'copper':(2.12,.158,12,5)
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
# Five original prop profiles. Each panel swells out from the metal border.
# Catmull-Rom samples give a continuous outline, even around the curved heel.
def curve(points,n=5):
    out=[]
    for j,p in enumerate(points):
        a,b,c,d=[points[k%len(points)] for k in (j-1,j,j+1,j+2)]
        for s in range(n):
            u=s/n
            out.append(tuple(.5*(2*B+(-A+C)*u+(2*A-5*B+4*C-D)*u*u+(-A+3*B-3*C+D)*u*u*u) for A,B,C,D in zip(a,b,c,d)))
    return out
def contour(p,y0,z0,fy,fz):
    return [(y0+(y-y0)*fy,z0+(z-z0)*fz) for y,z in p]
def panel(label,p,m):
    sections=[(.137,1.00),(.175,1.00),(.21,.975),(.245,.905),(.262,.825),(.274,.68),(.28,.48),(.283,.23)]
    for k in (-1,1):
        verts=[];faces=[];n=len(p)
        for row,(h,f) in enumerate(sections):
            for j,(y,z) in enumerate(contour(p,-1.035,-.94,f,f)):
                verts.append((h*k,y,z))
                if row>0:
                    a=(row-1)*n+j;b=(row-1)*n+(j+1)%n
                    faces.append((a,b,b+n,a+n)[::k])
        faces.append(tuple(range(len(verts)-n,len(verts)))[::k])
        mesh=bpy.data.meshes.new(label);mesh.from_pydata(verts,[],faces);mesh.update()
        o=bpy.data.objects.new(label,mesh);S.collection.objects.link(o);put(o,m)
# Directional, marbled grain across the wood / polished bone panels.
def grain(m):
    tree=m.node_tree
    uv=tree.nodes.new('ShaderNodeTexCoord')
    space=tree.nodes.new('ShaderNodeVectorRotate');space.rotation_type='X_AXIS'
    space.inputs['Angle'].default_value=.51
    tree.links.new(uv.outputs['Object'],space.inputs['Vector'])
    stretch=tree.nodes.new('ShaderNodeVectorMath');stretch.operation='MULTIPLY'
    stretch.inputs[1].default_value=(2,5.7,.45)
    tree.links.new(space.outputs[0],stretch.inputs[0])
    noise=tree.nodes.get('Noise Texture')
    noise.inputs['Scale'].default_value=3.9
    noise.inputs['Distortion'].default_value=.67
    tree.links.new(stretch.outputs[0],noise.inputs[0])
    tree.nodes.get('Bump').inputs['Distance'].default_value=.009
    ramp=tree.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position=.31
    ramp.color_ramp.elements[1].position=.68
    tree.links.new(noise.outputs['Fac'],ramp.inputs[0])
    tree.links.new(ramp.outputs[0],next(n for n in tree.nodes if n.type=='MIX_RGB').inputs[0])
grip=ivory if style=='sunburst' else walnut
grain(grip)
radius,slide,heel,drop={
    'drifter':(.04,.025,.025,.00),'wayfarer':(.195,-.075,-.015,-.105),
    'midnight':(.035,.09,.032,.045),'copper':(.208,.012,.129,.006),
    'sunburst':(.053,.035,.095,.016)
}[style]
p=[(-.595,-.365),(-.688,-.293),(-.845,-.213),(-.93,-.222),(-.961,-.34),
   (-1.033,-.532),(-1.203-slide,-.763),(-1.405-slide,-.98),
   (-1.50-slide-heel,-1.175),(-1.549-slide-heel,-1.435-drop+radius),
   (-1.549-slide-heel+.78*radius,-1.463-drop+.15*radius),(-1.35-slide,-1.457-drop),
   (-1.078-slide,-1.465-drop),(-.862+.12*radius,-1.463-drop),
   (-.841,-1.403-drop),(-.868,-1.228),(-.865,-1.087),
   (-.819,-.926),(-.728,-.772),(-.62,-.67),(-.513,-.605),(-.484,-.541)]
if style in ('wayfarer','copper'):
    p[8:16]=[(-1.526-slide,-1.183-drop),(-1.492-slide,-1.352-drop),
      (-1.38-slide,-1.442-drop),(-1.185-slide,-1.503-drop),
      (-.988,-1.514-drop),(-.872,-1.465-drop),(-.845,-1.407-drop),(-.858,-1.204)]
wide=.097 if style=='wayfarer' else .046
for j in range(15,21):
    y,z=p[j]
    p[j]=y+wide*[.36,.84,1,.93,.59,.20][j-15],z
for j in range(4,9):
    y,z=p[j]
    p[j]=y-.051*[.28,.72,1,.69,.46][j-4],z
wooden=curve(p)
frame=contour(wooden,-1.023,-.945,1.095,1.088)
trim_plate('Swept grip frame',frame,-.163,.163,steel if style not in ('copper','sunburst') else gold,.012)
panel('Rounded scales',wooden,grip)
# Radiused shoulders merge the side plate with the heel, leaving a deep undercut.
cheek=curve([(-.319,.198),(-.56,.26),(-.765,.168),(-.87,-.018),(-.971,-.096),
             (-.998,-.212),(-.886,-.218),(-.685,-.308),(-.53,-.486),
             (-.51,-.563),(-.383,-.57),(-.222,-.40),(-.172,-.122)])
trim_plate('Frame shoulder',cheek,-.202,.202,steel,.012)
for k in (-1,1):
    x=.283*k
    if style in ('sunburst','midnight'):
        for amount,height in [(.807,.267),(.766,.271)]:
            q=contour(wooden,-1.035,-.94,amount,amount)
            line([(k*height,y,z) for y,z in q+[q[0]]],.0048,ribbon)
    if style in ('wayfarer','sunburst','midnight'):
        y,z=-.967,-.833
        for r,depth,m in [(.108,.006,ribbon),(.087,.014,shadow),(.067,.019,grip if style!='sunburst' else gold)]:
            rod((x*.95,y,z),(x+k*depth,y,z),r,m,56,.003)
        badge(x+k*.023,y,z,.056,.06,emblem,accent if style!='midnight' else gold,.006)
    else:
        y,z=-1.015,-.916
        for r,depth,m in [(.058,.005,gold),(.036,.011,shadow)]:
            rod((x*.98,y,z),(x+k*depth,y,z),r,m,36,.004)
        line([(x+k*.014,y-.023,z-.017),(x+k*.014,y+.023,z+.017)],.004,gold)
    if style in ('sunburst','wayfarer'):
        for j in range(5):
            line([(k*.278,-1.125+(.028+.007*j)*cos(t*.15)-.008*j,-1.14+.061*sin(t*.15)-.012*j) for t in range(48)],.0036,ribbon)
    for y,z in [(-.763,-.092),(-.578,-.312),(-.351,-.426)]:
        rod((.182*k,y,z),(.213*k,y,z),.036,gold,32)
        line([(.214*k,y-.019,z-.011),(.214*k,y+.019,z+.011)],.005,shadow)
under=curve([(-.47,-.295),(-.482,-.502),(-.346,-.495),(-.07,-.389),(.31,-.373),(.485,-.252),(.486,-.109),(.213,-.2)])
trim_plate('Bowed underframe',under,-.184,.184,steel,.014)
block((0,.40,-.025),(.38,.173,.56),steel,.045)
block((0,-.52,-.02),(.42,.233,.58),steel,.075)
cylinder=steel if style not in ('copper','sunburst') else mat('Burnished nickel',(.225,.212,.202) if style=='copper' else (.29,.157,.051),.88,.259,86)
rod((0,-.54,0),(0,.31,0),.319,cylinder,64,.023)
for y in [-.51,-.41,.2,.275]:ring(y,0,.319,gold if y!=-.41 else shadow,.01)
for i in range(7):
    a=2*pi*(i+.5)/7
    orb(.315*cos(a),-.021,.315*sin(a),(.011,.221,.070),shadow).rotation_euler[1]=-a
    for y in (-.35,):
        orb(.319*cos(a),y,.319*sin(a),(.016,.016,.016),gold)
rod((0,-.67,0),(0,-.52,0),.346,steel,52,.026)
ring(-.65,0,.326,gold)
block((0,-.05,.312),(.27,1.13,.112),steel,.03)
if style in ('midnight','sunburst'):block((0,.051,.372),(.126,1.136,.04),shadow,.016)
rod((0,.44,.217),(0,L,.217),barrel,steel,sides,.019)
if style!='wayfarer':rod((-.059,.43,.007),(-.059,L-(.24 if style=='drifter' else .54),.007),.062,shadow if style in ('midnight','sunburst') else steel,24,.013)
if style in ('midnight','sunburst'):
    block((0,L/2+.21,.021),(.162,L-.51,.158),steel,.042)
    block((0,L/2+.215,.367),(.124,L-.49,.059),shadow,.01)
if style in ('copper','sunburst'):
    rod((0,.51,.217),(0,.883,.217),barrel+.024,shadow,28,.009)
    for i in range(5):ring(.56+i*.067,.217,barrel+.023,ribbon,.009)
for y in (.558,.61,L-.11,L-.061):ring(y,.217,barrel+.001,ribbon,.009)
fin=curve([(L-.058,.34),(L-.091,.428),(L-.18,.461),(L-.235,.446),(L-.242,.341)])
trim_plate('Crescent',fin,-.026,.026,ribbon,.006)
if style=='midnight':
    for j in range(11):block((0,.772+.185*j,.397),(.108,.125,.039),steel,.012)
if style=='copper':
    block((0,1.18,.044),(.154,1.23,.166),steel,.048)
for k in (-1,1):
    line([(k*barrel*.906,.66,.284),(k*barrel*.906,L-.13,.284)],.006,ribbon)
    for y in (-.52,.4):
        rod((k*.215,y,-.20),(k*.248,y,-.20),.038,ribbon)
    for i in range(12):
        t=i*.075
        line([(k*.136,-.46+t+j*.004,.316+.023*sin(j*pi/8)) for j in range(17)],.004,ribbon)
    line([(k*.15,-.65,.27),(k*.167,-.72,.02),(k*.098,-.775,-.23),(k*.041,-.814,-.28)],.012,ribbon)
    if style in ('sunburst','midnight'):
        for j in range(2):
            line([(k*.204,-.577+(.043+.012*j)*cos(.10*t),-.312+(.043+.012*j)*sin(.10*t)) for t in range(65)],.004,ribbon)
    if style in ('midnight','sunburst','copper'):
        block((k*.323,-.606,-.1),(.032,.145,.2),shadow,.018)
block((0,-.706,.13),(.28,.19,.52),steel,.065)
tube('Crest',[(0,-.7,.105,.096),(0,-.75,.29,.092),(0,-.748,.414,.081),(0,-.86,.482,.064),(0,-.99,.544,.053)],steel)
block((0,-.964,.552),(.17,.172,.041),gold,.022).rotation_euler.x=-.31
for j in range(4):rod((-.085,-1.02+.035*j,.591-j*.011),(.085,-1.02+.035*j,.591-j*.011),.009,shadow)
guard=curve([(-.475,-.468),(-.405,-.599),(-.27,-.735),(-.04,-.758),(.137,-.695),(.198,-.557),(.159,-.41),(-.07,-.347),(-.341,-.377)])
line([(0,y,z) for y,z in guard+[guard[0]]],.031,gold if style in ('drifter','sunburst','copper') else steel)
line([(0,-.187+.105*sin(a*pi/19),-.346-a*.017) for a in range(20)],.027,gold)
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
if style=='sunburst':
    for j in range(5):ring(1.2+j*.029,.217,barrel,ribbon,.005)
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
soft((-5,-1,1),(.83,.87,1),105,3.7)
soft((-3,0,-1),(.92,.7,.5),35,1.8)
position((-9,-.21,.48),(0,(L-1.58)/2,-.468),min(67,275/(L+1.59)))
render('shop',1100,580)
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
    ring(-.567-i*.032,0,.346,shadow,.004)
poses=[(-4.05,-5.65,1.30),(-3.25,-5.95,1.59),(-2.35,-6.3,1.84),(-1.48,-6.7,2.03),(-.63,-6.85,2.04)]
poses=[(Vector(poses[i//2])+Vector(poses[i//2+1]))/2 if i%2 else Vector(poses[i//2]) for i in range(9)]
from bpy_extras.object_utils import world_to_camera_view
import json
tips=[]
for i,pos in enumerate(poses):
    if preview and i not in [0,3]:continue
    position(pos,(0,-.2,-.73),46)
    render(str(i),640 if preview else 720,640 if preview else 720)

    uv=world_to_camera_view(S,cam,Vector((0,L,.217)))
    tips.append([round(uv.x,4),round(1-uv.y,4)])
if not preview:
    with open(style+'-tips.json','w') as out:json.dump(tips,out)
