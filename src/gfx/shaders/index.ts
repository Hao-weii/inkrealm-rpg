// 所有 Shader 程式清單（渲染器與編譯驗證腳本共用）。
import { FULLSCREEN_VS } from './common';
import { WORLD_FS } from './world';
import { CONTOUR_FS } from './contour';
import { ENTITY_FS, ENTITY_VS } from './entity';
import { WASH_FS } from './wash';

export interface ShaderSource {
  name: string;
  vs: string;
  fs: string;
}

export const SHADERS: Record<'world' | 'contour' | 'entity' | 'wash', ShaderSource> = {
  world: { name: 'Pass1 World', vs: FULLSCREEN_VS, fs: WORLD_FS },
  contour: { name: 'Pass2 Ink Contour & Dry Brush', vs: FULLSCREEN_VS, fs: CONTOUR_FS },
  entity: { name: 'Pass3 Entity', vs: ENTITY_VS, fs: ENTITY_FS },
  wash: { name: 'Pass4 Wash, Mist & Paper', vs: FULLSCREEN_VS, fs: WASH_FS },
};

export { MAX_LANDMARKS, MAX_FLOATERS, MAX_CASTERS } from './world';
export { MAX_DECALS } from './contour';
export { MAX_LIGHTS } from './wash';
