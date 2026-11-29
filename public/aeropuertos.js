// Aeropuertos: [codigo, ciudad, pais, lat, lon, zona, factor_mercado]
// zona: 'lima' | 'interior' | 'sudamerica'
const RAW = [
  ['LIM','Lima','Perú',-12.022,-77.114,'lima',1],
  // Interior del Perú
  ['CUZ','Cusco','Perú',-13.536,-71.939,'interior',1.12],
  ['AQP','Arequipa','Perú',-16.341,-71.583,'interior',1],
  ['IQT','Iquitos','Perú',-3.785,-73.309,'interior',1.08],
  ['PIU','Piura','Perú',-5.206,-80.616,'interior',1],
  ['TRU','Trujillo','Perú',-8.081,-79.109,'interior',0.97],
  ['CIX','Chiclayo','Perú',-6.787,-79.828,'interior',0.97],
  ['PCL','Pucallpa','Perú',-8.378,-74.574,'interior',1],
  ['TPP','Tarapoto','Perú',-6.509,-76.373,'interior',1],
  ['JUL','Juliaca','Perú',-15.467,-70.158,'interior',1],
  ['TCQ','Tacna','Perú',-18.053,-70.276,'interior',1],
  ['AYP','Ayacucho','Perú',-13.155,-74.204,'interior',1.03],
  ['CJA','Cajamarca','Perú',-7.139,-78.489,'interior',1.03],
  ['TBP','Tumbes','Perú',-3.552,-80.381,'interior',1.05],
  ['PEM','Puerto Maldonado','Perú',-12.613,-69.229,'interior',1.05],
  ['ANS','Andahuaylas','Perú',-13.706,-73.351,'interior',1.1],
  // Sudamérica
  ['BOG','Bogotá','Colombia',4.702,-74.147,'sudamerica',1],
  ['MDE','Medellín','Colombia',6.165,-75.423,'sudamerica',1.02],
  ['CTG','Cartagena','Colombia',10.443,-75.513,'sudamerica',1.05],
  ['CLO','Cali','Colombia',3.543,-76.382,'sudamerica',1],
  ['UIO','Quito','Ecuador',-0.141,-78.488,'sudamerica',0.92],
  ['GYE','Guayaquil','Ecuador',-2.157,-79.884,'sudamerica',0.9],
  ['SCL','Santiago','Chile',-33.393,-70.786,'sudamerica',0.95],
  ['EZE','Buenos Aires','Argentina',-34.822,-58.536,'sudamerica',1.05],
  ['COR','Córdoba','Argentina',-31.323,-64.208,'sudamerica',1.1],
  ['MDZ','Mendoza','Argentina',-32.832,-68.793,'sudamerica',1.1],
  ['GRU','São Paulo','Brasil',-23.435,-46.473,'sudamerica',1.05],
  ['GIG','Río de Janeiro','Brasil',-22.81,-43.25,'sudamerica',1.05],
  ['BSB','Brasilia','Brasil',-15.871,-47.918,'sudamerica',1.05],
  ['MVD','Montevideo','Uruguay',-34.838,-56.031,'sudamerica',1.1],
  ['ASU','Asunción','Paraguay',-25.24,-57.52,'sudamerica',1.12],
  ['LPB','La Paz','Bolivia',-16.513,-68.192,'sudamerica',1],
  ['VVI','Santa Cruz','Bolivia',-17.645,-63.135,'sudamerica',1.05],
  ['CCS','Caracas','Venezuela',10.603,-66.991,'sudamerica',1.3],
];
export const AEROPUERTOS = RAW.map(([codigo, ciudad, pais, lat, lon, zona, factor]) => ({ codigo, ciudad, pais, lat, lon, zona, factor }));
export const POR_CODIGO = Object.fromEntries(AEROPUERTOS.map(a => [a.codigo, a]));
export const ZONAS = { lima: 'Lima', interior: 'Interior del Perú', sudamerica: 'Sudamérica' };
