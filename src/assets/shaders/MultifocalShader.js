export const MultifocalShader = {
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uDistortion;
    uniform float uShowGuide;
    uniform float uFlipRightEye;
    
    uniform vec3 uLensColor;         
    uniform float uFilterIntensity;  
    uniform float uGradientMode;     
    uniform float uAntiReflex;       

    varying vec2 vUv;

    void main() {
      vec2 uvCalculo = vUv;

      bool ehOlhoDireito = (vUv.x >= 0.5);
      if (ehOlhoDireito && uFlipRightEye > 0.5) {
        uvCalculo.x = 1.0 - uvCalculo.x; 
      }

      float distCentroX = abs(uvCalculo.x - 0.5);

      float fatorPreset = clamp(uDistortion / 1.4, 0.0, 1.0);

      // Mantém Alto (1.4) e Média/Alta (0.9) intactos; puxa ainda mais para o centro em Média/Baixa (0.5) e Mínima (0.1)
      float faixaBaixa = 1.0 - smoothstep(0.05, 0.90, uDistortion);
      float degrauBaixo = pow(faixaBaixa, 1.9);

      float aberturaBase = mix(0.26, 0.16, fatorPreset) + mix(0.0, 0.11, degrauBaixo);
      float aberturaTopo = mix(1.26, 0.88, fatorPreset) + mix(0.0, 0.12, degrauBaixo);

      float larguraFunil = mix(aberturaBase, aberturaTopo, smoothstep(0.0, 1.0, uvCalculo.y));

      // Preserva o fechamento mais próximo do centro na Média/Baixa e solta gradualmente até a Mínima
      float apertoMeio = exp(-pow((uvCalculo.y - 0.5) / 0.22, 2.0));
      float reducaoAperto = mix(1.0, 0.72, degrauBaixo);
      larguraFunil -= apertoMeio * mix(0.50, 0.35, fatorPreset) * reducaoAperto;
      larguraFunil = max(larguraFunil, 0.05);

      float fatorFunilLateral = smoothstep(larguraFunil, larguraFunil + 0.08, distCentroX);

      // Mantém a distorção visível mais perto do centro na Média/Baixa (0.5) e suave na Mínima (0.1)
      float distorcaoEfetiva = mix(uDistortion, max(uDistortion, 0.74), faixaBaixa * (1.0 - degrauBaixo * 0.72));
      float fatorVertical = smoothstep(1.00, 0.0, uvCalculo.y) * distorcaoEfetiva;
      float intensidadeEfeito = fatorFunilLateral * fatorVertical;

      vec2 uvVideo = uvCalculo;

      if (intensidadeEfeito > 0.0) {
        uvVideo.x = mix(uvVideo.x, 1.7, 0.05 * intensidadeEfeito);
      }

      uvVideo = clamp(uvVideo, vec2(0.002), vec2(0.998));

      if (ehOlhoDireito && uFlipRightEye > 0.5) {
        uvVideo.x = 1.0 - uvVideo.x;
      }

      vec4 corOriginal = texture2D(tDiffuse, uvVideo);
      vec4 corBorrada = vec4(0.0);
      float tamanhoBlur = 0.003 * intensidadeEfeito;
      corBorrada += texture2D(tDiffuse, uvVideo + vec2(-tamanhoBlur, -tamanhoBlur));
      corBorrada += texture2D(tDiffuse, uvVideo + vec2(tamanhoBlur, -tamanhoBlur));
      corBorrada += texture2D(tDiffuse, uvVideo + vec2(-tamanhoBlur, tamanhoBlur));
      corBorrada += texture2D(tDiffuse, uvVideo + vec2(tamanhoBlur, tamanhoBlur));
      corBorrada /= 4.0;

      vec4 corBase = mix(corOriginal, corBorrada, smoothstep(0.0, 0.9, intensidadeEfeito));

      if (uFilterIntensity > 0.0) {
        float fatorFiltro = uFilterIntensity;
        
        if (uGradientMode > 0.5) {
          fatorFiltro *= smoothstep(0.2, 0.65, uvCalculo.y); 
        }
        
        corBase.rgb = mix(corBase.rgb, corBase.rgb * uLensColor, fatorFiltro);
      }

      if (uAntiReflex < 0.5) {
        float brilhoReflexo = sin(vUv.x * 25.0 + vUv.y * 15.0) * 0.04 + 0.04;
        corBase.rgb += vec3(brilhoReflexo + 0.06); 
      }

      if (uShowGuide > 0.5) {
        float linhaFunil = abs(distCentroX - larguraFunil);
        if (linhaFunil < 0.0025) {
          float frequenciaPontos = sin(vUv.y * 12000.0) * sin(vUv.x * 12000.0);
          if (frequenciaPontos > 0.0) {
            corBase = vec4(1.0, 1.0, 1.0, 1.0);
          }
        }
      }

      vec2 centroOlho = vUv - 0.5;
      centroOlho.x *= 1.0; 
      
      float raio = length(centroOlho);
      float mascaraVR = smoothstep(0.46, 0.50, raio);
      
      vec3 corFinalComBordaVR = mix(corBase.rgb, vec3(0.0, 0.0, 0.0), mascaraVR);

      gl_FragColor = vec4(corFinalComBordaVR, 1.0);
    }
  `,
};