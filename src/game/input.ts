// 每幀輸入快照：由介面層（鍵盤、滑鼠、手把、觸控）填寫，遊戲層只讀這個結構。

export interface InputState {
  /** 相機相對移動向量（x 右、y 前），長度 0–1 */
  move: [number, number];
  /** 世界座標的瞄準點，null 表示沿面向 */
  aim: [number, number] | null;
  /** 普攻按住 */
  attack: boolean;
  /** 本幀按下的神通欄位（0–3） */
  abilities: [boolean, boolean, boolean, boolean];
  dodge: boolean;
  /** 守勢（右鍵／C）：劍修格擋、其餘流派護體 */
  guard: boolean;
  interact: boolean;
  potion: boolean;
  /** 相機旋轉量（弧度／秒） */
  camYaw: number;
  camZoom: number;
}

export function emptyInput(): InputState {
  return { move: [0, 0], aim: null, attack: false, abilities: [false, false, false, false], dodge: false, guard: false, interact: false, potion: false, camYaw: 0, camZoom: 0 };
}
