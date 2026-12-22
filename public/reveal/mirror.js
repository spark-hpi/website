// Artwork coordinates, +Y down and +Z toward the viewer. Both canvases
// inherit the same resting rotation in CSS. The camera sits at (0,0,focal).
(() => {
  const vertex = `#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    uniform mat4 pose;
    uniform float focal;
    uniform bool fill;
    out vec3 point, localNormal;
    out vec2 uv;
    void main() {
      vec3 p = position / 32.;
      point = mat3(pose)*p;
      localNormal = normal;
      uv = .5 + p.xy / (1254.*(1.-p.z/focal));
      gl_Position = vec4(point.xy * vec2(1,-1) / 677., -point.z/512., 1.-point.z/focal);
      if (fill) {
        vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
        gl_Position = vec4(2.*corner-1.,.99,1);
      }
    }`;

  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D letters, board, bounds;
    uniform mat4 pose;
    uniform mat2 base;
    uniform vec4 word;
    uniform vec3 ink;
    uniform float focal, span;
    uniform bool fill, rest, circuit, rail;
    in vec3 point, localNormal;
    in vec2 uv;
    out vec4 pixel;

    // Angular width of the polished specular lobe, in radians.
    const float spread = .017;
    float gauss(float x) { return exp(-x*x); }
    float strip(float t, float a, float b, float w) {
      w = sqrt(w*w + spread*spread);
      return smoothstep(a-w,a+w,t) * (1.-smoothstep(b-w,b+w,t));
    }
    vec3 linear(vec3 c) { return pow(max(c,vec3(0)),vec3(2.2)); }

    // Fixed studio in artwork axes. Mercury's strip lights describe the
    // environment in display values. Convert to radiance before filtering.
    vec3 studio(vec3 r) {
      float u = dot(r.xy,vec2(.978,.208)), v = dot(r.xy,vec2(-.208,.978));
      float h = v-.22*u+.34*u*u+.00024*(point.y+18.);
      float l = 162.-60.*sin(6.4*h-.37)+27.*sin(7.*u+.64);
      l -= 107.*gauss((h+.44)/.122);
      l += 88.*strip(h,-.387,-.24,.043) - 70.*strip(h,.22,.33,.06);
      l += 134.*strip(h,.37,.515,.045);
      l -= 102.*gauss((u-.61)/.10)+88.*gauss((u+.645)/.119);
      l += 147.*strip(u,.70,.87,.073)+142.*strip(u,-.899,-.76,.04);
      // Strip boxes and black flags around the side and rear of the
      // studio. Finite distance gives the long walls some parallax.
      float k = r.x + .21*r.y + .0034*point.x;
      float side = 139.+81.*sin(10.*k-1.4)+42.*sin(18.*k+.7);
      side += 94.*strip(k,-.88,-.73,.075)+82.*strip(k,.26,.41,.09);
      side -= 76.*gauss((k+.42)/.10)+83.*gauss((k-.72)/.10);
      side += 65.*gauss((k+.19)/.08)+62.*gauss((k-1.2)/.09);
      side += 31.*sin(11.*r.z+3.*r.y);
      side += 107.*strip(r.z,-.55,-.42,.06)-39.*strip(r.z,-.87,-.64,.075);
      l = mix(side,l,smoothstep(-.14,.36,r.z));
      l += 38.*gauss((h-.245)/.098)*gauss((u+.34)/.25)+22.*gauss((h+.06)/.105);
      float cool = gauss((h-.32)/.115)*smoothstep(.1,.55,r.z);
      // Soft toe retains detail in the reflected flags.
      l = 16. + .5*(l-16.+sqrt((l-16.)*(l-16.)+1850.));
      float c = (l-128.)/135.;
      vec3 silver = vec3(l) + vec3(-8,1,16) * max(0.,1.-c*c);
      return linear(mix(silver,vec3(l*.63,l*.89+22.,l+103.),.4*cool)/255.);
    }

    // Ray march only for hits on ink. In object space, the two extrema
    // of each 4px column bound the solid, including the oblique extrusion.
    float visible(vec3 ray, float t) {
      mat3 inv = transpose(mat3(pose));
      vec3 a = inv*point, b = inv*ray;
      float reach = abs(b.z)<.001 ? t : min(t, (b.z<0. ? -118.-a.z : 100.-a.z)/b.z);
      float clearance = 1.;
      for (int i=0; i<36; i++) {
        float d = 6.+(float(i)+.5)*max(0.,reach-6.)/36.;
        vec3 p = a+b*d;
        if (d>=reach || max(abs(p.x),abs(p.y))>=639.) break;
        vec2 z = textureLod(bounds,.5+p.xy/1280.,0.).rg*255.-vec2(128,127);
        float inside = min(z.x-p.z,z.y+p.z);
        if (inside>5.) return 0.;
        clearance = min(clearance,1.-smoothstep(1.,5.,inside));
      }
      return clearance;
    }

    // Project the plane intersection back through the very same camera
    // before comparing with the DOM bounds. The plane clears the back tip.
    const float plane = -360.;
    float lettering(vec3 r, vec3 dx, vec3 dy, vec3 px, vec3 py) {
      if (r.z>=-.02) return 0.;
      float t = (plane-point.z)/r.z;
      vec2 scale = 1./((1.-plane/focal)*word.zw);
      vec2 st = base*(point.xy+r.xy*t)*scale-word.xy/word.zw;
      if (any(lessThan(st,vec2(0))) || any(greaterThan(st,vec2(1)))) return 0.;
      // Project both the pixel differential and the glossy lobe. Filter
      // along the longer axis separately to retain thin strokes and gaps.
      vec3 a=px+t*dx, b=py+t*dy;
      vec2 du=base*(a.xy-r.xy*(a.z/r.z))*scale;
      vec2 dv=base*(b.xy-r.xy*(b.z/r.z))*scale;
      vec2 texels=vec2(textureSize(letters,0));
      float u=length(du*texels), v=length(dv*texels);
      vec2 axis = u>v ? du : dv;
      float blur = spread*t*length(scale*texels)/max(-r.z,.2);
      float lod = log2(max(blur,max(min(u,v),max(u,v)/3.)));
      float alpha = 0.;
      for(int i=-1;i<=1;i++) {
        vec2 q=st+axis*(float(i)/3.);
        if (all(greaterThanEqual(q,vec2(0))) && all(lessThanEqual(q,vec2(1))))
          alpha += textureLod(letters,q,lod).a/3.;
      }
      return alpha>.002 ? alpha*visible(r,t) : 0.;
    }

    void main() {
      float alpha = 253./255.;
      if (rest) {
        // Match even the low-alpha fringe of the source at registration:
        // the canvas spans 1354 artwork pixels in span device pixels, and a
        // board of any size is sampled at texel centres when they coincide.
        vec2 at = vec2(gl_FragCoord.x,span-gl_FragCoord.y)*(1354./span)-50.;
        if(any(lessThan(at,vec2(0))) || any(greaterThanEqual(at,vec2(1254)))) discard;
        vec4 original = texture(board,at/1254.);
        alpha = original.a;
        if (fill || (circuit && !rail)) {
          pixel = vec4((circuit ? original.rgb : vec3(.46,.49,.55))*alpha,alpha);
          return;
        }
      }
      if (circuit && !rail) {
        pixel = vec4(texture(board,uv).rgb*alpha,alpha);
        return;
      }

      vec3 eye = normalize(vec3(0,0,focal)-point);
      vec3 n = normalize(mat3(pose)*localNormal);
      vec3 ray = reflect(-eye,n);
      vec3 dx = dFdx(ray), dy = dFdy(ray);
      vec3 major = dot(dx,dx)>dot(dy,dy) ? dx : dy;
      vec3 delta = major * min(.42,.18/max(length(major),.001));
      vec3 radiance = studio(ray);
      float footprint = length(major);
      if (footprint>.012) {
        vec3 filtered = .4*radiance + .3*(studio(normalize(ray+delta))+studio(normalize(ray-delta)));
        radiance = mix(radiance,filtered,smoothstep(.012,.036,footprint));
        // A fraction of a pixel can span most of the studio at the lip.
        radiance = mix(radiance,vec3(.39,.42,.48),.82*smoothstep(.22,1.,footprint));
      }
      float mask = lettering(ray,dx,dy,dFdx(point),dFdy(point));
      radiance = mix(radiance,linear(ink),mask*.88);

      // Schlick conductor, no diffuse lobe. Roll the brightest boxes
      // smoothly into display white without lifting the flags.
      float grazing = 1.-clamp(dot(n,eye),0.,1.);
      vec3 f = mix(vec3(.972,.963,.934),vec3(1),pow(grazing,5.));
      vec3 c = radiance * f * 1.06;
      c = min(c,vec3(.85))+.15*(1.-exp(-max(c-.85,vec3(0))/.15));
      pixel = vec4(pow(c,vec3(1./2.2))*alpha,alpha);
    }`;

  function geometry(mesh) {
    const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    const vertices = bytes(mesh.vertices);
    const n = mesh.columns, count = vertices.length / 12;
    const indices = new Uint16Array((count - n)*6);
    if (!count || count > 65535 || count % n) throw new Error("Invalid Mirror mesh");
    for (let k=n, j=0; k<count; k++) {
      const l = (k+1)%n ? k+1 : k+1-n;
      indices[j++] = k-n;
      indices[j++] = l-n;
      indices[j++] = k;
      indices[j++] = l-n;
      indices[j++] = l;
      indices[j++] = k;
    }
    return { vertices, indices, bounds: bytes(mesh.bounds), face: mesh.faceRows*n*6 };
  }

  function projection(canvas, circuit, mesh, image, mask) {
    const gl = canvas.getContext("webgl2", { antialias: true, depth: true });
    if (!gl) throw new Error("WebGL 2 unavailable");
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.DITHER);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.SHORT, false, 12, 0);
    gl.vertexAttribPointer(1, 3, gl.SHORT, true, 12, 6);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

    const loc = {};
    for (const name of ["pose","base","focal","span","word","ink","rest","fill","circuit","rail","letters","board","bounds"])
      loc[name] = gl.getUniformLocation(program, name);
    gl.uniform1f(loc.focal, sparkMirrorMesh.focal);
    gl.uniform1f(loc.span, canvas.width);
    gl.uniform1i(loc.circuit, circuit);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    function texture(name, unit, source) {
      const handle = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, handle);
      if (name === "bounds") {
        const n = sparkMirrorMesh.resolution;
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, n, n, 0, gl.RG, gl.UNSIGNED_BYTE, source);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(loc[name], unit);
      return handle;
    }
    let boardTexture = texture("board", 0, image);
    texture("letters", 1, mask);
    texture("bounds", 2, mesh.bounds);
    const count = mesh.indices.length, face = mesh.face;
    return {
      board(image) {
        gl.deleteTexture(boardTexture);
        boardTexture = texture("board", 0, image);
      },
      layout(base, box, color) {
        gl.uniformMatrix2fv(loc.base, false, [base.a,base.b,base.c,base.d]);
        gl.uniform4f(loc.word, ...box);
        gl.uniform3f(loc.ink, ...color);
      },
      draw(pose, rest, resolution) {
        if (canvas.width !== resolution) {
          canvas.width = canvas.height = resolution;
          gl.viewport(0, 0, resolution, resolution);
          gl.uniform1f(loc.span, resolution);
        }
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniformMatrix4fv(loc.pose, false, pose);
        gl.uniform1i(loc.rest, rest);
        gl.uniform1i(loc.fill, false);
        gl.uniform1i(loc.rail, false);
        gl.drawElements(gl.TRIANGLES, face, gl.UNSIGNED_SHORT, 0);
        gl.uniform1i(loc.rail, true);
        gl.drawElements(gl.TRIANGLES, count-face, gl.UNSIGNED_SHORT, face*2);
        // Fill only uncovered pixels, behind the mesh, including fringe
        // samples beyond the fitted outline of the six tips.
        if (rest) {
          gl.uniform1i(loc.fill, true);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
      },
      check() {
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw new Error("Mirror rendering failed");
      }
    };
  }

  async function renderer(canvases, word, boardUrl) {
    const mask = getComputedStyle(word).maskImage.match(/data:image\/svg\+xml;base64,([\w+/=]+)/);
    if (!mask) throw new Error("Missing wordmark mask");
    const raster = document.createElement("canvas");
    raster.width = 2048;
    raster.height = 512;
    const source = atob(mask[1]).replace("<svg ", `<svg width="${raster.width}" height="${raster.height}" `);
    const board = new Image(), svg = new Image();
    board.src = boardUrl;
    svg.src = "data:image/svg+xml;base64," + btoa(source);
    await Promise.all([board.decode(), svg.decode()]);
    const brush = raster.getContext("2d");
    brush.drawImage(svg, 0, 0);
    const mesh = geometry(sparkMirrorMesh);
    return canvases.map((canvas,i) => projection(canvas, i===1, mesh, board, raster));
  }

  window.createSparkMirror = (poster, reduced) => {
    const art = poster.querySelector(".artwork");
    const images = [...art.querySelectorAll("img.device")];
    const canvases = [...art.querySelectorAll("canvas.device")];
    const word = art.querySelector(".word");
    let selected = false, loading = false, failed = false, render, base;
    let x = 0, y = 0, vx = 0, vy = 0, targetX = 0, targetY = 0;
    let frame = 0, last = 0;
    let slow = 0, scaled = false;
    // Canvas pixels, from 1354 up to 2708 (one per texel of a 2x board):
    // one per device pixel for the silver, 1.5 for the board, whose fine
    // print then survives the CSS rotation's resampling. Set from the layout.
    let pixels = 1354, boardPixels = 1354;
    let silver = true, board = false;
    // The board texture: the drawing layer's own image until another is chosen.
    let boardSource = images[1].src, boardShown = "";
    const enabled = () => selected && !failed && !reduced.matches && !document.hidden;

    function reset() {
      cancelAnimationFrame(frame);
      frame = x = y = vx = vy = targetX = targetY = 0;
      for (const canvas of canvases) canvas.hidden = true;
      for (const image of images) image.style.visibility = "";
    }

    function fallback(error) {
      failed = true;
      reset();
      console.warn("Using the static Mirror artwork.", error);
    }

    function paint(front = silver, back = board) {
      // Express the hero's axis in the unrotated artwork frame. The pivot
      // is fixed at the center of the original 1254 square, with no drift.
      const tilt = 20 * Math.min(1, Math.hypot(x, y));
      const turn = new DOMMatrix();
      if (tilt) turn.rotateAxisAngleSelf(-base.c*x-base.d*y, base.a*x+base.b*y, 0, tilt);
      const pose = turn.toFloat32Array();
      // If the device repeatedly misses frames, reduce fragment work on
      // both views together. Keep the full resolution at the rest pose.
      const resolution = (n) => scaled && tilt ? Math.max(752, Math.round(n * .6)) : n;
      if (front) render[0].draw(pose, !tilt, resolution(pixels));
      if (back) render[1].draw(pose, !tilt, resolution(boardPixels));
    }

    function layout() {
      if (!enabled() || !render) return;
      try {
        const rect = art.getBoundingClientRect();
        const style = getComputedStyle(images[0]);
        base = new DOMMatrix(style.transform);
        const size = parseFloat(style.width);
        const device = size * 1354 / 1254 * devicePixelRatio;
        pixels = Math.min(2708, Math.max(1354, Math.ceil(device)));
        boardPixels = Math.min(2708, Math.max(1354, Math.ceil(device * 1.5)));
        const cx = rect.left + parseFloat(style.left) + size/2;
        const cy = rect.top + parseFloat(style.top) + size/2;
        const mark = word.getBoundingClientRect();
        const box = [mark.left-cx, mark.top-cy, mark.width, mark.height].map(v => v*1254/size);
        const swatch = document.createElement("canvas").getContext("2d");
        swatch.fillStyle = getComputedStyle(word).backgroundColor;
        swatch.fillRect(0, 0, 1, 1);
        const color = Array.from(swatch.getImageData(0, 0, 1, 1).data.slice(0,3), c => c/255);
        for (const view of render) view.layout(base, box, color);
        paint();
        for (const view of render) view.check();
        for (const canvas of canvases) canvas.hidden = false;
        for (const image of images) image.style.visibility = "hidden";
      } catch (error) { fallback(error); }
    }

    async function refresh() {
      if (!enabled()) return reset();
      if (loading) return;
      if (!render) {
        loading = true;
        const source = boardSource;
        try { render = await renderer(canvases, word, source); boardShown = source; }
        catch (error) { return fallback(error); }
        finally { loading = false; }
      }
      layout();
      schedule();
      showBoard();
    }

    // Swap the board texture once its image has decoded. A choice made in
    // the meantime wins; a board that fails to decode leaves the last one.
    async function showBoard() {
      const source = boardSource;
      if (!render || failed || source === boardShown) return;
      const image = new Image();
      image.src = source;
      try { await image.decode(); }
      catch (error) { return console.warn("Keeping the previous board.", error); }
      if (source !== boardSource || failed) return;
      try {
        for (const view of render) view.board(image);
        boardShown = source;
        if (enabled() && base) paint();
      } catch (error) { fallback(error); }
    }

    function schedule() {
      if (!frame && enabled() && render && (targetX !== x || targetY !== y || vx || vy)) {
        slow = 0;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    function tick(time) {
      frame = 0;
      if (!enabled()) return;
      // Exact solution of a critically damped spring, in radians scaled
      // by the angular limit. A new target preserves both velocities.
      const dt = Math.max(0, time-last)/1000;
      last = time;
      slow = dt > .027 ? slow + 1 : 0;
      if (slow >= 4) scaled = true;
      const omega = 24, decay = Math.exp(-omega*dt);
      const ax = vx + omega*(x-targetX), ay = vy + omega*(y-targetY);
      x = targetX + (x-targetX + ax*dt)*decay;
      y = targetY + (y-targetY + ay*dt)*decay;
      vx = (vx - omega*ax*dt)*decay;
      vy = (vy - omega*ay*dt)*decay;
      if (Math.hypot(x-targetX,y-targetY,vx/omega,vy/omega) < .0004) {
        x = targetX; y = targetY; vx = vy = 0;
      } else frame = requestAnimationFrame(tick);
      try { paint(); } catch (error) { fallback(error); }
    }

    for (const canvas of canvases) canvas.addEventListener("webglcontextlost", fallback);
    reduced.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", layout);
    // The theme editor can change the reflected wordmark independently of the OS.
    new MutationObserver(layout).observe(document.documentElement, {
      attributes: true, attributeFilter: ["data-theme", "style"]
    });
    window.addEventListener("resize", layout);
    window.addEventListener("orientationchange", layout);
    return {
      get enabled() { return enabled(); },
      select(on) { selected = on; refresh(); },
      setBoard(source) {
        if (!source || source === boardSource) return;
        boardSource = source;
        showBoard();
      },
      // Reveal owns the screen-space clip. Update a previously occluded
      // view immediately on exposure, even when the spring has settled.
      layers(front, back) {
        if (enabled() && render && ((front && !silver) || (back && !board))) {
          try { paint(front && !silver, back && !board); } catch (error) { fallback(error); }
        }
        silver = front; board = back;
      },
      aim(px, py) {
        if (!enabled()) return;
        const scale = Math.max(1, Math.hypot(px, py));
        targetX = px / scale;
        targetY = py / scale;
        schedule();
      }
    };
  };
})();
