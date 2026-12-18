// Each site couples a location with its 3D model. Add more entries here later.
import sampleHouse from './sample-house.obj';

export const SITES = [
  {
    id: 'home',
    name: 'Home plot (sample house)',
    lat: 51.9914097,
    lon: 5.126387,
    timeZone: 'Europe/Amsterdam',
    rotation: 0, // degrees clockwise, if the model's north is off
    modelName: 'sample-house.obj',
    model: sampleHouse,
  },
];
