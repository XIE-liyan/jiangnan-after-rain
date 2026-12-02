const windUniforms = {
  clock: { value:0 },
  weatherWind: { value:.38 },
};

export function setWind(time, state) {
  windUniforms.clock.value = time;
  windUniforms.weatherWind.value = .23 + .58*state.rain + .13*state.mist;
}

export function bendLeaves(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.foliageClock = windUniforms.clock;
    shader.uniforms.weatherWind = windUniforms.weatherWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float foliageClock, weatherWind;')
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 stem = instanceMatrix[3].xyz;
        float flutter = sin(foliageClock * (3.0 + .52*sin(stem.z*4.1))
          + 2.71*stem.x + 3.67*stem.z + stem.y*7.4);
        float tip = smoothstep(-.28, .52, position.y);
        transformed.z += flutter * tip * (.32 + weatherWind*.51);
        transformed.x += sin(foliageClock*1.32 + stem.x*2.6 + stem.z) * tip * (.16 + weatherWind*.29);
        #endif
      `);
  };
  return material;
}
