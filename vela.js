/* A family of filaments swept around a lobed ring. Angles in radians. */
function drawVela(ctx, size, phase, pitch, yaw, roll, strands=112) {
  const {sin,cos,PI}=Math, TAU=2*PI;
  const count=232, ca=cos(pitch),sa=sin(pitch),cb=cos(yaw),sb=sin(yaw),cc=cos(roll),sc=sin(roll);
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,size,size);
  ctx.setTransform(size*.448,0,0,size*.448,size*.5,size*.5);
  ctx.globalCompositeOperation="lighter";
  const path=[];
  for(let i=0;i<count;i++){
    const a=TAU*i/count;
    const wave=5*a+phase*.6;
    const b=3*a+phase;
    path.push([cos(a),sin(a), .596+.13*cos(wave), .25+.027*sin(wave),cos(b),sin(b), .19*sin(wave)]);
  }
  ctx.lineWidth=.0022;
  for(let j=0;j<strands;j++){
    const p=j/(strands-1),v=4.55*p;
    const cv=cos(v), sv=sin(v);
    const hot=Math.pow(.5+.5*cos(v*3.1+phase*.85),3);
    const glow=Math.pow(.5+.5*sin(p*PI*2-phase),2);
    ctx.strokeStyle='rgba(255,'+Math.round(109+hot*76)+','+Math.round(50+hot*76)+','+(.27+.27*hot+.13*glow)*(130/strands)+')';
    ctx.beginPath();
    for(let i=0;i<count;i++){
      const n=path[i];
      const r=n[2]+n[3]*(n[4]*cv-n[5]*sv);
      const x=n[0]*r, y=n[1]*r, z=n[6]+.29*(n[5]*cv+n[4]*sv);
      const gy=y*ca-z*sa, gz=y*sa+z*ca;
      const gx=x*cb+gz*sb;
      const projection=3.8/(3.8+x*sb-gz*cb);
      ctx.lineTo((gx*cc-gy*sc)*projection,(gx*sc+gy*cc)*projection);
    }
    ctx.closePath();
    ctx.stroke();
  }
}
