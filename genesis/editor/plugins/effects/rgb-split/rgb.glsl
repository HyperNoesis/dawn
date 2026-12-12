#version 300 es
precision highp float; uniform sampler2D uTex; uniform float amount; in vec2 vUv; out vec4 o;
void main(){ float s = amount * 0.02; o = vec4(texture(uTex, vUv + vec2(s,0.)).r, texture(uTex, vUv).g, texture(uTex, vUv - vec2(s,0.)).b, texture(uTex, vUv).a); }
