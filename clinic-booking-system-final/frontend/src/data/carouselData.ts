export type Slide = {
  src: string;
  alt: string;
};

import banner1 from '../assets/banner.jpg';
import banner2 from '../assets/banner2.png';
import banner3 from '../assets/banner3.png';
export const carouselData: Slide[] = [
  {
    src: banner1,
    alt: 'Đặt lịch khám trực tuyến'
  },
  {
    src: banner2,
    alt: 'Đặt lịch khám trực tuyến'
  },
  {
    src: banner3,
    alt: 'Đặt lịch khám trực tuyến'
  }
];
