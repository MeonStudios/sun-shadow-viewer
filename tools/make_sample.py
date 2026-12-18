# Generates a simple sample scene as OBJ. Units: metres. Y up, -Z = north, +X = east.
verts, faces, out = [], [], []
def box(name, x0, x1, y0, y1, z0, z1):
    out.append(f"o {name}")
    b = len(verts) + 1
    for y in (y0, y1):
        for (x, z) in ((x0, z0), (x1, z0), (x1, z1), (x0, z1)):
            verts.append((x, y, z)); out.append(f"v {x} {y} {z}")
    i = lambda k: b + k
    for f in ((0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)):
        out.append("f " + " ".join(str(i(k)) for k in f))
def gable_house(name, x0, x1, z0, z1, wall_h, ridge_h):
    # walls as box, roof ridge runs east-west (along x)
    box(name + "_walls", x0, x1, 0, wall_h, z0, z1)
    out.append(f"o {name}_roof")
    b = len(verts) + 1
    zm = (z0 + z1) / 2
    pts = [(x0, wall_h, z0), (x1, wall_h, z0), (x1, wall_h, z1), (x0, wall_h, z1), (x0, ridge_h, zm), (x1, ridge_h, zm)]
    for p in pts:
        verts.append(p); out.append("v %g %g %g" % p)
    for f in ((0,1,5,4),(2,3,4,5),(0,4,3),(1,2,5)):
        out.append("f " + " ".join(str(b + k) for k in f))

out.append("# Sample scene for the sun & shadow viewer. Metres, Y up, -Z north, +X east.")
# Main house: 6 m wide (x), 10 m deep (z), front faces north. Garden to the south.
gable_house("house", 0, 6, -10, 0, 6, 9.5)
# Neighbours either side (terraced row)
gable_house("neighbour_west", -6, 0, -10, 0, 6, 9.5)
gable_house("neighbour_east", 6, 12, -10, 0, 6.5, 10)
# Garden fences, 1.8 m high, 12 m long garden
box("fence_west", -0.05, 0.05, 0, 1.8, 0, 12)
box("fence_east", 5.95, 6.05, 0, 1.8, 0, 12)
box("fence_south", 0, 6, 0, 1.8, 11.95, 12.05)
# Shed at the back of the garden
box("shed", 3.5, 6, 0, 2.4, 9.5, 12)
# Tree in the neighbour's garden (trunk + crown)
box("tree_trunk", -3.2, -2.8, 0, 3, 7.8, 8.2)
box("tree_crown", -5, -1, 3, 7, 6, 10)
def fix(lines):
    res=[]; obj=[]; 
    def flush():
        idx=[int(k) for l in obj if l.startswith("f ") for k in l.split()[1:]]
        if idx:
            vs=[verts[k-1] for k in set(idx)]
            c=[sum(v[i] for v in vs)/len(vs) for i in range(3)]
        for l in obj:
            if l.startswith("f "):
                ids=[int(k) for k in l.split()[1:]]
                a,b,cc=[verts[k-1] for k in ids[:3]]
                e1=[b[i]-a[i] for i in range(3)]; e2=[cc[i]-a[i] for i in range(3)]
                n=[e1[1]*e2[2]-e1[2]*e2[1], e1[2]*e2[0]-e1[0]*e2[2], e1[0]*e2[1]-e1[1]*e2[0]]
                fc=[sum(verts[k-1][i] for k in ids)/len(ids) for i in range(3)]
                if sum(n[i]*(fc[i]-c[i]) for i in range(3))<0: ids=ids[::-1]
                l="f "+" ".join(map(str,ids))
            res.append(l)
        obj.clear()
    for l in lines:
        if l.startswith("o "): flush()
        obj.append(l)
    flush(); return res
out=fix(out)
open(__import__("sys").argv[1], "w").write("\n".join(out) + "\n")
