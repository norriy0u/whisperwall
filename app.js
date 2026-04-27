/* ===== app.js — Three.js Scene, Pond, Ripples ===== */

const App = (function() {
  let scene, camera, renderer, clock;
  let pondMesh, moonGlow;
  let ripples = [];
  let raycaster, mouse;
  let hoveredRipple = null;
  let isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  
  const MAX_RIPPLES = 20;

  const CAT_COLORS = {
    peaceful: 0x4a90c4,
    mysterious: 0x8a4fc8,
    funny: 0xc49a2a,
    sad: 0x8899aa,
    fierce: 0xc44a4a
  };

  // Custom water shader
  const waterVertexShader = `
    varying vec2 vUv;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPosition.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPosition;
    }
  `;

  const waterFragmentShader = `
    uniform float time;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    void main() {
      vec2 uv = vUv;
      float d = length(vWorldPos.xz);
      
      // Slow sine waves for water surface
      float wave = sin(d * 1.5 - time * 0.5) * 0.5 + 0.5;
      float wave2 = sin(vWorldPos.x * 2.0 + time * 0.3) * sin(vWorldPos.z * 2.0 - time * 0.4) * 0.5 + 0.5;
      
      vec3 baseColor = vec3(0.04, 0.12, 0.24); // deep blue
      vec3 highlight = vec3(0.1, 0.2, 0.4);
      vec3 finalColor = mix(baseColor, highlight, wave * wave2);
      
      // Fake specular moon glint near center
      float glint = exp(-length(vWorldPos.xz) * 1.2) * (sin(time * 0.8) * 0.5 + 0.5);
      finalColor += vec3(0.2, 0.3, 0.5) * glint * 0.5;
      
      gl_FragColor = vec4(finalColor, 0.85);
    }
  `;

  function init() {
    const container = document.getElementById('canvas-container');
    const canvas = document.getElementById('pond-canvas');
    
    // Scene & Camera
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a1628, 0.04);
    
    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    // Initial camera position high up for pan animation
    camera.position.set(0, 20, 15);
    camera.lookAt(0, 0, 0);

    // Renderer
    renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    clock = new THREE.Clock();
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    createPond();
    createStars();
    loadStoredRipples();

    // Event listeners
    window.addEventListener('resize', onWindowResize);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('click', onClick);
    window.addEventListener('touchstart', onTouchStart, {passive: false});

    // Start animation loop
    renderer.setAnimationLoop(animate);
    
    // Entry pan animation
    panCameraDown();
  }

  function panCameraDown() {
    let startY = 20, startZ = 15;
    let endY = 8, endZ = 12; // final viewing angle
    let duration = 2.0;
    let elapsed = 0;
    
    function pan() {
      elapsed += clock.getDelta();
      let t = Math.min(elapsed / duration, 1.0);
      let easeOutCubic = 1 - Math.pow(1 - t, 3);
      
      camera.position.y = startY + (endY - startY) * easeOutCubic;
      camera.position.z = startZ + (endZ - startZ) * easeOutCubic;
      camera.lookAt(0, 0, 0);
      
      if (t < 1.0) requestAnimationFrame(pan);
    }
    requestAnimationFrame(pan);
  }

  function createPond() {
    // Water plane
    const geometry = new THREE.PlaneGeometry(40, 40, 64, 64);
    geometry.rotateX(-Math.PI / 2);
    
    const material = new THREE.ShaderMaterial({
      vertexShader: waterVertexShader,
      fragmentShader: waterFragmentShader,
      uniforms: { time: { value: 0 } },
      transparent: true,
      depthWrite: false
    });
    
    pondMesh = new THREE.Mesh(geometry, material);
    scene.add(pondMesh);

    // Moon reflection
    const moonGeo = new THREE.SphereGeometry(0.5, 16, 16);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(0, -0.2, -2);
    moon.scale.y = 0.1; // flatten
    scene.add(moon);
    
    // Glow sprite
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    
    // For AdditiveBlending, black is completely transparent.
    ctx.fillStyle = '#000000';
    ctx.fillRect(0,0,128,128);
    
    const grad = ctx.createRadialGradient(64,64,0, 64,64,64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, 'rgba(100,150,255,0.6)');
    grad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,128,128);
    const tex = new THREE.CanvasTexture(canvas);
    
    const glowMat = new THREE.SpriteMaterial({ 
      map: tex, 
      color: 0xffffff, 
      transparent: true, 
      blending: THREE.AdditiveBlending,
      depthWrite: false 
    });
    moonGlow = new THREE.Sprite(glowMat);
    moonGlow.position.set(0, 0.1, -2);
    moonGlow.scale.set(6, 6, 1);
    scene.add(moonGlow);
  }

  function createStars() {
    const geo = new THREE.BufferGeometry();
    const count = 300;
    const pos = new Float32Array(count * 3);
    for(let i=0; i<count*3; i+=3) {
      pos[i] = (Math.random() - 0.5) * 60;
      pos[i+1] = 5 + Math.random() * 20; // in sky
      pos[i+2] = (Math.random() - 0.5) * 60 - 10;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0x88bbff, size: 0.15, transparent: true, opacity: 0.6 });
    const stars = new THREE.Points(geo, mat);
    scene.add(stars);
  }

  function createRipple(data, isNew = false) {
    const group = new THREE.Group();
    // Random position within pond viewing area
    const x = (Math.random() - 0.5) * 16;
    const z = (Math.random() - 0.5) * 12 + 2; // Bias slightly forward
    group.position.set(x, 0.05, z); // Slightly above water
    
    // Save metadata
    group.userData = {
      id: data.id,
      name: data.name,
      category: data.category,
      time: data.time,
      audio: data.audio,
      color: CAT_COLORS[data.category] || 0xffffff,
      baseSpeed: 1.0,
      currentSpeed: 1.0,
      phase: Math.random() * Math.PI * 2, // Random starting animation phase
      isPlaying: false,
      rings: [],
      entryScale: isNew ? 0 : 1 // For spawn animation
    };

    const numRings = 4;
    for(let i=0; i<numRings; i++) {
      const r = 0.2 + i * 0.15;
      const geo = new THREE.RingGeometry(r, r + 0.04, 32);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ 
        color: group.userData.color, 
        transparent: true, 
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      });
      const mesh = new THREE.Mesh(geo, mat);
      // Ring specific animation offset
      mesh.userData = { offset: i * 0.25 };
      group.userData.rings.push(mesh);
      group.add(mesh);
      
      // Invisible hit plane for raycasting
      if (i === numRings - 1) {
        const hitGeo = new THREE.CircleGeometry(2.0, 16);
        hitGeo.rotateX(-Math.PI / 2);
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.userData.isHitArea = true;
        group.add(hitMesh);
      }
    }
    
    scene.add(group);
    ripples.push(group);
    
    // Cleanup if too many
    if (ripples.length > MAX_RIPPLES) {
      const oldest = ripples.shift();
      scene.remove(oldest);
      oldest.userData.rings.forEach(r => {
        r.geometry.dispose();
        r.material.dispose();
      });
    }
  }

  function loadStoredRipples() {
    const saved = JSON.parse(localStorage.getItem('whisper_ripples') || '[]');
    saved.forEach(data => createRipple(data));
  }

  function saveRipple(data) {
    const saved = JSON.parse(localStorage.getItem('whisper_ripples') || '[]');
    saved.push(data);
    if (saved.length > MAX_RIPPLES) saved.shift();
    localStorage.setItem('whisper_ripples', JSON.stringify(saved));
  }

  function updateTooltip(group) {
    const tt = document.getElementById('ripple-tooltip');
    if (!group) {
      tt.classList.add('hidden');
      return;
    }
    document.getElementById('tt-name').textContent = group.userData.name;
    document.getElementById('tt-cat').textContent = group.userData.category.toUpperCase();
    
    // Time ago
    const ms = Date.now() - group.userData.time;
    let timeStr = '';
    if (ms < 60000) timeStr = 'just now';
    else if (ms < 3600000) timeStr = Math.floor(ms/60000) + 'm ago';
    else if (ms < 86400000) timeStr = Math.floor(ms/3600000) + 'h ago';
    else timeStr = Math.floor(ms/86400000) + 'd ago';
    
    document.getElementById('tt-time').textContent = timeStr;
    tt.classList.remove('hidden');
  }

  function handleInteraction(clientX, clientY) {
    mouse.x = (clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(clientY / window.innerHeight) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(ripples, true);
    
    let found = null;
    for (let i = 0; i < intersects.length; i++) {
      if (intersects[i].object.userData.isHitArea) {
        found = intersects[i].object.parent;
        break;
      }
    }
    
    if (found !== hoveredRipple) {
      if (hoveredRipple) {
        // Reset hover state
        hoveredRipple.userData.rings.forEach(r => r.material.color.setHex(hoveredRipple.userData.color));
      }
      hoveredRipple = found;
      if (hoveredRipple) {
        // Apply hover state
        document.body.style.cursor = 'pointer';
        hoveredRipple.userData.rings.forEach(r => {
          const c = new THREE.Color(hoveredRipple.userData.color);
          c.multiplyScalar(1.5); // Brighten
          r.material.color.set(c);
        });
        updateTooltip(hoveredRipple);
      } else {
        document.body.style.cursor = 'default';
        updateTooltip(null);
      }
    }
    
    // Position tooltip
    if (hoveredRipple) {
      const tt = document.getElementById('ripple-tooltip');
      tt.style.left = (clientX + 15) + 'px';
      tt.style.top = (clientY + 15) + 'px';
    }
    
    return hoveredRipple;
  }

  function onMouseMove(e) {
    if (!isMobile) handleInteraction(e.clientX, e.clientY);
  }

  function onClick(e) {
    // Ignore clicks on UI elements
    if (e.target.closest('#record-panel') || e.target.closest('#modal-overlay')) return;
    
    const clicked = handleInteraction(e.clientX, e.clientY);
    if (clicked && !clicked.userData.isPlaying) {
      playRipple(clicked);
    }
  }

  function onTouchStart(e) {
    if (e.target.closest('#record-panel') || e.target.closest('#modal-overlay') || e.touches.length === 0) return;
    const t = e.touches[0];
    const touched = handleInteraction(t.clientX, t.clientY);
    if (touched && !touched.userData.isPlaying) {
      playRipple(touched);
    }
    // Auto hide tooltip after a bit on mobile
    setTimeout(() => updateTooltip(null), 3000);
  }

  function playRipple(group) {
    group.userData.isPlaying = true;
    group.userData.currentSpeed = 2.5; // Fast pulse
    
    WhisperAudio.playWhisper(
      group.userData.audio,
      () => { /* started */ },
      () => {
        // ended
        group.userData.isPlaying = false;
        group.userData.currentSpeed = group.userData.baseSpeed;
      }
    );
  }

  function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function animate() {
    const dt = clock.getDelta();
    const time = clock.getElapsedTime();

    if (pondMesh) {
      pondMesh.material.uniforms.time.value = time;
    }

    // Moon slow bobbing
    if (moonGlow) {
      moonGlow.position.x = sinWave(time * 0.2, 0.5);
    }

    // Animate ripples
    ripples.forEach(group => {
      const ud = group.userData;
      ud.phase += dt * ud.currentSpeed;
      
      // Spawn animation
      if (ud.entryScale < 1) {
        ud.entryScale = Math.min(1, ud.entryScale + dt * 2.0);
        group.scale.set(ud.entryScale, ud.entryScale, ud.entryScale);
      }

      ud.rings.forEach(ring => {
        // Continuous expansion and fading loop
        let p = (ud.phase * 0.5 + ring.userData.offset) % 1.0; 
        
        // Scale 1 to 3.0
        const s = 1.0 + p * 2.0;
        ring.scale.set(s, s, s);
        
        // Opacity fade in and out (parabola)
        let op = Math.sin(p * Math.PI);
        ring.material.opacity = op * (ud.isPlaying ? 0.8 : 0.4);
      });
    });

    renderer.render(scene, camera);
  }

  function sinWave(t, amp) { return Math.sin(t) * amp; }

  // API for UI
  return {
    init,
    addWhisper: function(data) {
      data.id = Date.now().toString() + Math.random().toString().substring(2,6);
      data.time = Date.now();
      createRipple(data, true);
      saveRipple(data);
      return data;
    }
  };
})();
