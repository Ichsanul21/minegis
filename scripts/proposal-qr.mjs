import QRCode from 'qrcode';
import { mkdirSync } from 'node:fs';

const message =
  'Halo, mas Tomi, kami tertarik untuk mengobrol tentang aplikasi MineGIS, boleh kita obrolkan sekarang atau kita atur jadwal bertemu?';
const url = `https://wa.me/6281258070694?text=${encodeURIComponent(message)}`;

mkdirSync('proposal/assets/contact', { recursive: true });
await QRCode.toFile('proposal/assets/contact/whatsapp-qr.png', url, {
  width: 1000,
  margin: 2,
  errorCorrectionLevel: 'Q',
  color: { dark: '#0b1511', light: '#ffffff' },
});

console.log('proposal/assets/contact/whatsapp-qr.png');
console.log(url);
