import * as THREE from "three";

/**
 * Fresnel material — adds edge glow effect for organic forms.
 * Based on MeshPhysicalMaterial with custom fresnel shader.
 */
export function createFresnelMaterial(
  baseColor: THREE.Color,
  fresnelColor: THREE.Color,
  options?: {
    opacity?: number;
    fresnelPower?: number;
    fresnelIntensity?: number;
  }
): THREE.ShaderMaterial {
  const {
    opacity = 0.6,
    fresnelPower = 2.0,
    fresnelIntensity = 0.8,
  } = options || {};

  const vertexShader = `
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `;

  const fragmentShader = `
    uniform vec3 baseColor;
    uniform vec3 fresnelColor;
    uniform float opacity;
    uniform float fresnelPower;
    uniform float fresnelIntensity;
    
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    
    void main() {
      vec3 normal = normalize(vNormal);
      vec3 viewDir = normalize(vViewPosition);
      
      // Fresnel effect: stronger at edges
      float fresnel = pow(1.0 - abs(dot(normal, viewDir)), fresnelPower);
      fresnel *= fresnelIntensity;
      
      // Mix base color with fresnel color
      vec3 finalColor = mix(baseColor, fresnelColor, fresnel);
      
      gl_FragColor = vec4(finalColor, opacity);
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms: {
      baseColor: { value: baseColor },
      fresnelColor: { value: fresnelColor },
      opacity: { value: opacity },
      fresnelPower: { value: fresnelPower },
      fresnelIntensity: { value: fresnelIntensity },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  return material;
}