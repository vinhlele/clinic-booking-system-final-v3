import { useCallback, useEffect, useState } from 'react';
import { Container, Row, Col, Card, Spinner, Form, InputGroup, Button, Pagination, Badge } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { fetchNews, type News, type NewsQueryParams } from '../../api/news';
import '../../styles/news-section.css';

export default function NewsList() {
  const [news, setNews] = useState<News[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');
  const navigate = useNavigate();

  // Pagination
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize] = useState(12);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  // Search & Filter
  const [keyword, setKeyword] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('publishedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const loadNews = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params: NewsQueryParams = {
        status: 'PUBLISHED', // Chỉ hiển thị news đã PUBLISHED
        page: currentPage,
        size: pageSize,
        sortBy,
        sortDir,
      };

      if (keyword.trim()) params.keyword = keyword.trim();
      if (categoryFilter) params.category = categoryFilter;
      if (fromDate) params.fromDate = dateToLocalDateTime(fromDate, false);
      if (toDate) params.toDate = dateToLocalDateTime(toDate, true);

      const response = await fetchNews(params);
      setNews(response.content);
      setTotalPages(response.totalPages);
      setTotalElements(response.totalElements);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể tải tin tức';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize, sortBy, sortDir, keyword, categoryFilter, fromDate, toDate]);

  useEffect(() => {
    void loadNews();
  }, [loadNews]);

  const handleSearch = () => {
    setCurrentPage(0);
    void loadNews();
  };

  const handleResetFilters = () => {
    setKeyword('');
    setCategoryFilter('');
    setFromDate('');
    setToDate('');
    setCurrentPage(0);
  };

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
    setCurrentPage(0);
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

  const truncateText = (text: string, maxLength: number = 150) => {
    if (!text || text.length <= maxLength) return text;
    return text.substring(0, maxLength).trim() + '...';
  };

  const handleNewsClick = (newsItem: News) => {
    navigate(`/news/${newsItem.id}`);
  };

  /**
   * Convert date (YYYY-MM-DD) to ISO format "yyyy-MM-ddTHH:mm:ss" for query params
   * Backend expects ISO.DATE_TIME format
   */
  function dateToLocalDateTime(dateStr: string, isEndDate: boolean = false): string {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      if (Number.isNaN(date.getTime())) return '';

      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');

      if (isEndDate) {
        return `${year}-${month}-${day}T23:59:59`;
      }
      return `${year}-${month}-${day}T00:00:00`;
    } catch {
      return dateStr;
    }
  }

  // Lấy danh sách categories từ news hiện có
  const categories = Array.from(new Set(news.map((n) => n.category).filter(Boolean)));

  return (
    <Container className="py-5">
      <div className="mb-4">
        <h1 className="mb-3">Tin tức y tế</h1>
        <p className="text-muted">Cập nhật những thông tin y tế mới nhất và hữu ích</p>
      </div>

      {/* Search & Filter */}
      <Card className="mb-4">
        <Card.Body>
          <Row className="g-3">
            <Col md={4}>
              <InputGroup>
                <Form.Control
                  placeholder="Tìm kiếm theo tiêu đề, nội dung..."
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                />
                <Button variant="outline-primary" onClick={handleSearch}>
                  Tìm
                </Button>
              </InputGroup>
            </Col>
            <Col md={2}>
              <Form.Control
                type="text"
                placeholder="Thể loại"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setCurrentPage(0);
                }}
              />
            </Col>
            <Col md={2}>
              <Form.Control
                type="date"
                placeholder="Từ ngày"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setCurrentPage(0);
                }}
              />
            </Col>
            <Col md={2}>
              <Form.Control
                type="date"
                placeholder="Đến ngày"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setCurrentPage(0);
                }}
              />
            </Col>
            <Col md={2}>
              <Form.Select
                value={`${sortBy}-${sortDir}`}
                onChange={(e) => {
                  const [field, dir] = e.target.value.split('-');
                  setSortBy(field);
                  setSortDir(dir as 'asc' | 'desc');
                  setCurrentPage(0);
                }}
              >
                <option value="publishedAt-desc">Mới nhất</option>
                <option value="publishedAt-asc">Cũ nhất</option>
                <option value="title-asc">Tiêu đề A-Z</option>
                <option value="title-desc">Tiêu đề Z-A</option>
              </Form.Select>
            </Col>
          </Row>
          <Row className="mt-2">
            <Col>
              <Button variant="outline-secondary" size="sm" onClick={handleResetFilters}>
                Xóa bộ lọc
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-5">
          <Spinner animation="border" role="status">
            <span className="visually-hidden">Đang tải...</span>
          </Spinner>
          <p className="text-muted mt-3">Đang tải tin tức...</p>
        </div>
      ) : news.length === 0 ? (
        <div className="text-center py-5">
          <p className="text-muted">
            {keyword || categoryFilter || fromDate || toDate
              ? 'Không tìm thấy tin tức nào phù hợp với bộ lọc.'
              : 'Hiện chưa có tin tức nào.'}
          </p>
        </div>
      ) : (
        <>
          <Row className="g-4">
            {news.map((item) => (
              <Col key={item.id} md={6} lg={4}>
                <Card
                  className="news-card h-100 news-card--clickable"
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
                      <small className="news-card__read-more">Đọc thêm →</small>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="d-flex justify-content-center mt-4">
              <Pagination>
                <Pagination.First
                  onClick={() => setCurrentPage(0)}
                  disabled={currentPage === 0}
                />
                <Pagination.Prev
                  onClick={() => setCurrentPage((prev) => Math.max(0, prev - 1))}
                  disabled={currentPage === 0}
                />
                {Array.from({ length: totalPages }, (_, i) => i).map((page) => {
                  if (
                    page === 0 ||
                    page === totalPages - 1 ||
                    (page >= currentPage - 2 && page <= currentPage + 2)
                  ) {
                    return (
                      <Pagination.Item
                        key={page}
                        active={page === currentPage}
                        onClick={() => setCurrentPage(page)}
                      >
                        {page + 1}
                      </Pagination.Item>
                    );
                  } else if (page === currentPage - 3 || page === currentPage + 3) {
                    return <Pagination.Ellipsis key={page} />;
                  }
                  return null;
                })}
                <Pagination.Next
                  onClick={() => setCurrentPage((prev) => Math.min(totalPages - 1, prev + 1))}
                  disabled={currentPage === totalPages - 1}
                />
                <Pagination.Last
                  onClick={() => setCurrentPage(totalPages - 1)}
                  disabled={currentPage === totalPages - 1}
                />
              </Pagination>
            </div>
          )}

          <div className="text-center text-muted mt-3">
            Hiển thị {news.length} / {totalElements} tin tức
          </div>
        </>
      )}
    </Container>
  );
}

