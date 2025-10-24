import { Carousel } from 'react-bootstrap';
import { carouselData } from '../../data/carouselData';
import '../../styles/carousel.css';

export default function Banner() {
  return (
    <section className="banner" aria-label="Banner nổi bật">
      <Carousel
        controls
        indicators
        pause="hover"
        interval={5000}   // ms (null để tắt auto)
        fade              // bỏ nếu muốn slide ngang
        touch
        keyboard
      >
        {carouselData.map((s, i) => (
          <Carousel.Item key={i}>
            <img className="d-block w-100 banner-img" src={s.src} alt={s.alt} />
          </Carousel.Item>
        ))}
      </Carousel>
    </section>
  );
}
