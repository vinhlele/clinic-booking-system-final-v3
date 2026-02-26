import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Container, Spinner, Button, Badge } from 'react-bootstrap';
import { fetchNewsById, type News } from '../../api/news';
import '../../styles/news-section.css';

export default function NewsDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [news, setNews] = useState<News | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (id) {
      loadNews();
    }
  }, [id]);

  const loadNews = async () => {
    if (!id) return;
    
    try {
      setLoading(true);
      setError('');
      const data = await fetchNewsById(Number(id));
      setNews(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể tải tin tức';
      setError(message);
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
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateString;
    }
  };

  if (loading) {
    return (
      <Container className="news-detail py-5">
        <div className="text-center">
          <Spinner animation="border" role="status">
            <span className="visually-hidden">Đang tải...</span>
          </Spinner>
          <p className="text-muted mt-3">Đang tải tin tức...</p>
        </div>
      </Container>
    );
  }

  if (error || !news) {
    return (
      <Container className="news-detail py-5">
        <div className="text-center">
          <p className="text-danger">{error || 'Không tìm thấy tin tức'}</p>
          <Button variant="outline-primary" onClick={() => navigate('/')}>
            Về trang chủ
          </Button>
        </div>
      </Container>
    );
  }

  return (
    <Container className="news-detail">
      <div className="news-detail__header">
        <Button
          variant="outline-secondary"
          onClick={() => navigate(-1)}
          className="mb-3"
        >
          ← Quay lại
        </Button>

        {news.category && (
          <div className="news-detail__category">{news.category}</div>
        )}

        <h1 className="news-detail__title">{news.title}</h1>

        <div className="news-detail__meta">
          {news.author && (
            <span>
              <strong>Tác giả:</strong> {news.author}
            </span>
          )}
          {news.publishedAt && (
            <span>
              <strong>Ngày đăng:</strong> {formatDate(news.publishedAt)}
            </span>
          )}
          {news.status === 'PUBLISHED' && (
            <Badge bg="success">Đã xuất bản</Badge>
          )}
        </div>
      </div>

      {news.imageUrl && (
        <img
          src={news.imageUrl}
          alt={news.title}
          className="news-detail__image"
        />
      )}

      {news.content && (
        <div className="news-detail__content">{news.content}</div>
      )}

      {!news.content && (
        <div className="text-center text-muted py-5">
          <p>Nội dung đang được cập nhật...</p>
        </div>
      )}
    </Container>
  );
}

