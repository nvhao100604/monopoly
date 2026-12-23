import * as Phaser from 'phaser';
import BootScene from './scenes/BootScene';
import MainScene from './scenes/MainScene';

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 1600,
  height: 1600,
  backgroundColor: '#145a39',
  parent: 'phaser-container',
  antialias: true,
  roundPixels: false,
  scene: [BootScene, MainScene],
  audio: {
    disableWebAudio: true,
    noAudio: true,
  },
};
