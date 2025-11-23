import { useEffect, useState } from 'react';
import { Container, Row, Col, Card, Spinner, Button } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { fetchNews, type News } from '../../api/news';
import '../../styles/news-section.css';

export default function NewsSection() {
  const [news, setNews] = useState<News[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    loadNews();
  }, []);

  const loadNews = async () => {
    try {
      setLoading(true);
      // Chỉ lấy tin tức đã PUBLISHED
      const response = await fetchNews({
        status: 'PUBLISHED',
        page: 0,
        size: 6,
        sortBy: 'publishedAt',
        sortDir: 'desc',
      });
      setNews(response.content);
    } catch (error) {
      console.error('Error loading news:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('vi-VN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  const truncateText = (text: string, maxLength: number = 120) => {
    if (!text || text.length <= maxLength) return text;
    return text.substring(0, maxLength).trim() + '...';
  };

  const handleNewsClick = (newsItem: News) => {
    navigate(`/news/${newsItem.id}`);
  };

  return (
    <section className="news-section py-5">
      <Container>
        <div className="news-section__header text-center mb-5">
          <h2 className="news-section__title">Tin tức y tế</h2>
          <p className="news-section__subtitle text-muted">
            Cập nhật những thông tin y tế mới nhất và hữu ích
          </p>
          <Button
            variant="outline-primary"
            onClick={() => navigate('/news')}
            className="mt-3"
          >
            Xem tất cả tin tức →
          </Button>
        </div>

        {loading ? (
          <div className="text-center py-5">
            <Spinner animation="border" role="status">
              <span className="visually-hidden">Đang tải...</span>
            </Spinner>
            <p className="text-muted mt-3">Đang tải tin tức...</p>
          </div>
        ) : news.length === 0 ? (
          <div className="text-center py-5">
            <p className="text-muted">Hiện chưa có tin tức nào.</p>
          </div>
        ) : (
          <Row className="g-4">
            {news.map((item) => (
              <Col key={item.id} md={6} lg={4}>
                <Card
                  className={`news-card h-100 news-card--clickable`}
                  onClick={() => handleNewsClick(item)}
                  style={{ cursor: 'pointer' }}
                >
                  {item.imageUrl && (
                    <div className="news-card__image-wrapper">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="news-card__image"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement;
                          target.style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                  <Card.Body className="news-card__body">
                    {item.category && (
                      <div className="news-card__category">
                        <span className="news-card__category-name">{item.category}</span>
                      </div>
                    )}
                    <Card.Title className="news-card__title">{item.title}</Card.Title>
                    {item.content && (
                      <Card.Text className="news-card__description">
                        {truncateText(item.content)}
                      </Card.Text>
                    )}
                    <div className="news-card__footer">
                      {item.publishedAt && (
                        <small className="text-muted news-card__date">
                          {formatDate(item.publishedAt)}
                        </small>
                      )}
                      <small className="news-card__read-more">
                        Đọc thêm →
                      </small>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </Container>
    </section>
  );
}

