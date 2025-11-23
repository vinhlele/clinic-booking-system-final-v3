import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Pagination,
  Row,
  Spinner,
  Table,
} from "react-bootstrap";
import {
  createNews,
  deleteNews,
  deleteAllNews,
  fetchNews,
  updateNews,
  uploadNewsImage,
  type News,
  type NewsRequest,
  type NewsQueryParams,
} from "../../api/news";
import "../../styles/appointment.css";

type NewsFormState = {
  title: string;
  content: string;
  category: string;
  status: string;
  author: string;
  publishedAt: string;
  imageUrl: string;
  imageFile: File | null;
};

const emptyForm: NewsFormState = {
  title: "",
  content: "",
  category: "",
  status: "DRAFT",
  author: "",
  publishedAt: "",
  imageUrl: "",
  imageFile: null,
};

function toDateTimeLocal(value?: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const iso = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString();
  return iso.slice(0, 16);
}

/**
 * Convert datetime-local value to format "dd/MM/yyyy HH:mm" (matching backend pattern)
 * Input: "2025-11-23T01:57" (from datetime-local input)
 * Output: "23/11/2025 01:57" (matching backend pattern)
 */
function toLocalDateTime(value: string): string {
  if (!value) return "";
  try {
    // datetime-local format: "YYYY-MM-DDTHH:mm"
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    
    return `${day}/${month}/${year} ${hours}:${minutes}`;
  } catch {
    return value;
  }
}

/**
 * Convert date (YYYY-MM-DD) to ISO format "yyyy-MM-ddTHH:mm:ss" for query params
 * Backend expects ISO.DATE_TIME format
 * fromDate: "2025-11-23" -> "2025-11-23T00:00:00"
 * toDate: "2025-11-23" -> "2025-11-23T23:59:59"
 */
function dateToLocalDateTime(dateStr: string, isEndDate: boolean = false): string {
  if (!dateStr) return "";
  try {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return "";
    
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

function formatDisplayDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("vi-VN");
}

export default function AdminNews() {
  const [newsList, setNewsList] = useState<News[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(0);
  const [pageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  
  // Search & Filter
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("publishedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NewsFormState>({ ...emptyForm });
  const [editing, setEditing] = useState<News | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<News | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);

  const loadNews = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: NewsQueryParams = {
        page: currentPage,
        size: pageSize,
        sortBy,
        sortDir,
      };
      
      if (keyword.trim()) params.keyword = keyword.trim();
      if (statusFilter) params.status = statusFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (fromDate) params.fromDate = dateToLocalDateTime(fromDate, false);
      if (toDate) params.toDate = dateToLocalDateTime(toDate, true);

      const response = await fetchNews(params);
      setNewsList(response.content);
      setTotalPages(response.totalPages);
      setTotalElements(response.totalElements);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể tải tin tức";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize, sortBy, sortDir, keyword, statusFilter, categoryFilter, fromDate, toDate]);

  useEffect(() => {
    void loadNews();
  }, [loadNews]);

  const handleSearch = () => {
    setCurrentPage(0);
    void loadNews();
  };

  const handleResetFilters = () => {
    setKeyword("");
    setStatusFilter("");
    setCategoryFilter("");
    setFromDate("");
    setToDate("");
    setCurrentPage(0);
  };

  const openCreateModal = () => {
    setEditing(null);
    setForm({ ...emptyForm });
    setShowForm(true);
  };

  const openEditModal = (newsItem: News) => {
    setEditing(newsItem);
    setForm({
      title: newsItem.title || "",
      content: newsItem.content || "",
      category: newsItem.category || "",
      status: newsItem.status || "DRAFT",
      author: newsItem.author || "",
      publishedAt: toDateTimeLocal(newsItem.publishedAt),
      imageUrl: newsItem.imageUrl || "",
      imageFile: null,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditing(null);
    setForm({ ...emptyForm });
  };

  const handleFormChange = (field: keyof NewsFormState, value: string | File | null) => {
    setForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleImageUpload = async (file: File) => {
    setUploadingImage(true);
    try {
      const imageUrl = await uploadNewsImage(file);
      setForm((prev) => ({ ...prev, imageUrl, imageFile: file }));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể upload ảnh";
      setError(message);
    } finally {
      setUploadingImage(false);
    }
  };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError("Tiêu đề không được để trống.");
      return;
    }
    
    setSaving(true);
    setError("");
    
    try {
      const payload: NewsRequest = {
        title: form.title.trim(),
        content: form.content.trim() || undefined,
        category: form.category.trim() || undefined,
        status: form.status,
        author: form.author.trim() || undefined,
        publishedAt: form.publishedAt ? toLocalDateTime(form.publishedAt) : undefined,
        imageUrl: form.imageUrl || undefined,
      };

      if (editing) {
        await updateNews(editing.id, payload);
      } else {
        await createNews(payload);
      }
      
      closeForm();
      await loadNews();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể lưu tin tức.";
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteNews(deleteTarget.id);
      setDeleteTarget(null);
      await loadNews();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể xóa tin tức.";
      setError(message);
    } finally {
      setDeleting(false);
    }
  };

  const confirmDeleteAll = async () => {
    setDeletingAll(true);
    try {
      const result = await deleteAllNews();
      setShowDeleteAllModal(false);
      setError("");
      await loadNews();
      alert(`Đã xóa ${result.deletedCount} tin tức thành công!`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể xóa tất cả tin tức.";
      setError(message);
    } finally {
      setDeletingAll(false);
    }
  };

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortDir("desc");
    }
    setCurrentPage(0);
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case "PUBLISHED":
        return <Badge bg="success">Đã xuất bản</Badge>;
      case "DRAFT":
        return <Badge bg="secondary">Bản nháp</Badge>;
      case "ARCHIVED":
        return <Badge bg="warning">Đã lưu trữ</Badge>;
      default:
        return <Badge bg="secondary">{status || "—"}</Badge>;
    }
  };

  return (
    <div className="page-section">
      <Row className="align-items-center mb-3">
        <Col>
          <h2 className="mb-0">Quản lý tin tức</h2>
          <p className="text-muted mb-0">
            Thêm, chỉnh sửa và quản lý các tin tức y tế của phòng khám.
          </p>
        </Col>
        <Col className="text-end">
          <div className="d-flex gap-2 justify-content-end">
            {totalElements > 0 && (
              <Button 
                variant="outline-danger" 
                onClick={() => setShowDeleteAllModal(true)}
              >
                Xóa tất cả ({totalElements})
              </Button>
            )}
            <Button onClick={openCreateModal}>+ Tạo tin tức</Button>
          </div>
        </Col>
      </Row>

      {/* Search & Filter */}
      <Card className="mb-3">
        <Card.Body>
          <Row className="g-3">
            <Col md={4}>
              <InputGroup>
                <Form.Control
                  placeholder="Tìm kiếm theo tiêu đề, nội dung..."
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleSearch()}
                />
                <Button variant="outline-secondary" onClick={handleSearch}>
                  Tìm
                </Button>
              </InputGroup>
            </Col>
            <Col md={2}>
              <Form.Select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(0);
                }}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="DRAFT">Bản nháp</option>
                <option value="PUBLISHED">Đã xuất bản</option>
                <option value="ARCHIVED">Đã lưu trữ</option>
              </Form.Select>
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
        <Alert variant="danger" onClose={() => setError("")} dismissible>
          {error}
        </Alert>
      )}

      {loading ? (
        <Card body className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" />
          <span>Đang tải tin tức...</span>
        </Card>
      ) : newsList.length === 0 ? (
        <Card body className="text-center text-muted">
          {keyword || statusFilter || categoryFilter || fromDate || toDate
            ? "Không tìm thấy tin tức nào phù hợp với bộ lọc."
            : "Chưa có tin tức nào."}
        </Card>
      ) : (
        <>
          <Card>
            <Card.Body>
              <Table responsive hover className="align-middle">
                <thead>
                  <tr>
                    <th>
                      <Button
                        variant="link"
                        className="p-0 text-decoration-none text-dark"
                        onClick={() => handleSort("title")}
                      >
                        Tiêu đề{" "}
                        {sortBy === "title" && (sortDir === "asc" ? "↑" : "↓")}
                      </Button>
                    </th>
                    <th>Ảnh</th>
                    <th>Thể loại</th>
                    <th>Tác giả</th>
                    <th>
                      <Button
                        variant="link"
                        className="p-0 text-decoration-none text-dark"
                        onClick={() => handleSort("publishedAt")}
                      >
                        Ngày xuất bản{" "}
                        {sortBy === "publishedAt" && (sortDir === "asc" ? "↑" : "↓")}
                      </Button>
                    </th>
                    <th>Trạng thái</th>
                    <th style={{ width: 160 }}>Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {newsList.map((newsItem) => (
                    <tr key={newsItem.id}>
                      <td>
                        <div className="fw-semibold">{newsItem.title}</div>
                        {newsItem.content && (
                          <div className="text-muted small" style={{ maxWidth: 300 }}>
                            {newsItem.content.substring(0, 100)}
                            {newsItem.content.length > 100 ? "..." : ""}
                          </div>
                        )}
                      </td>
                      <td>
                        {newsItem.imageUrl ? (
                          <img
                            src={newsItem.imageUrl}
                            alt={newsItem.title}
                            style={{ width: 80, height: 60, objectFit: "cover", borderRadius: 4 }}
                          />
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td>{newsItem.category || "—"}</td>
                      <td>{newsItem.author || "—"}</td>
                      <td>{formatDisplayDate(newsItem.publishedAt)}</td>
                      <td>{getStatusBadge(newsItem.status)}</td>
                      <td>
                        <div className="d-flex gap-2">
                          <Button
                            size="sm"
                            variant="outline-primary"
                            onClick={() => openEditModal(newsItem)}
                          >
                            Sửa
                          </Button>
                          <Button
                            size="sm"
                            variant="outline-danger"
                            onClick={() => setDeleteTarget(newsItem)}
                          >
                            Xóa
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card.Body>
          </Card>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="d-flex justify-content-center mt-3">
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

          <div className="text-center text-muted mt-2">
            Hiển thị {newsList.length} / {totalElements} tin tức
          </div>
        </>
      )}

      {/* Create/Edit Modal */}
      <Modal show={showForm} onHide={closeForm} centered size="lg">
        <Form onSubmit={submitForm}>
          <Modal.Header closeButton={!saving}>
            <Modal.Title>{editing ? "Chỉnh sửa tin tức" : "Tạo tin tức"}</Modal.Title>
          </Modal.Header>
          <Modal.Body className="d-grid gap-3">
            <Form.Group controlId="newsTitle">
              <Form.Label>Tiêu đề *</Form.Label>
              <Form.Control
                value={form.title}
                onChange={(e) => handleFormChange("title", e.target.value)}
                placeholder="Nhập tiêu đề tin tức"
                required
              />
            </Form.Group>

            <Form.Group controlId="newsContent">
              <Form.Label>Nội dung</Form.Label>
              <Form.Control
                as="textarea"
                rows={6}
                value={form.content}
                onChange={(e) => handleFormChange("content", e.target.value)}
                placeholder="Nhập nội dung tin tức"
              />
            </Form.Group>

            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="newsCategory">
                  <Form.Label>Thể loại</Form.Label>
                  <Form.Control
                    value={form.category}
                    onChange={(e) => handleFormChange("category", e.target.value)}
                    placeholder="Ví dụ: Sức khỏe, Y tế..."
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="newsStatus">
                  <Form.Label>Trạng thái</Form.Label>
                  <Form.Select
                    value={form.status}
                    onChange={(e) => handleFormChange("status", e.target.value)}
                  >
                    <option value="DRAFT">Bản nháp</option>
                    <option value="PUBLISHED">Đã xuất bản</option>
                    <option value="ARCHIVED">Đã lưu trữ</option>
                  </Form.Select>
                </Form.Group>
              </Col>
            </Row>

            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="newsAuthor">
                  <Form.Label>Tác giả</Form.Label>
                  <Form.Control
                    value={form.author}
                    onChange={(e) => handleFormChange("author", e.target.value)}
                    placeholder="Tên tác giả"
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="newsPublishedAt">
                  <Form.Label>Ngày xuất bản</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    value={form.publishedAt}
                    onChange={(e) => handleFormChange("publishedAt", e.target.value)}
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group controlId="newsImage">
              <Form.Label>Ảnh đại diện</Form.Label>
              {form.imageUrl && (
                <div className="mb-2">
                  <img
                    src={form.imageUrl}
                    alt="Preview"
                    style={{ maxWidth: "100%", maxHeight: 200, borderRadius: 4 }}
                  />
                </div>
              )}
              <Form.Control
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleImageUpload(file);
                  }
                }}
                disabled={uploadingImage}
              />
              {uploadingImage && (
                <Form.Text className="text-muted">
                  <Spinner animation="border" size="sm" /> Đang upload ảnh...
                </Form.Text>
              )}
            </Form.Group>
          </Modal.Body>
          {error && (
            <Alert variant="danger" onClose={() => setError("")} dismissible>
              {error}
            </Alert>
          )}
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={closeForm} disabled={saving}>
              Hủy
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Spinner animation="border" size="sm" /> : "Lưu tin tức"}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        show={!!deleteTarget}
        onHide={() => (deleting ? undefined : setDeleteTarget(null))}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title>Xóa tin tức</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Bạn có chắc chắn muốn xóa tin tức{" "}
          <strong>{deleteTarget?.title}</strong>? Hành động này không thể hoàn tác.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteTarget(null)}
            disabled={deleting}
          >
            Hủy
          </Button>
          <Button variant="danger" onClick={confirmDelete} disabled={deleting}>
            {deleting ? <Spinner animation="border" size="sm" /> : "Xóa"}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Delete All Confirmation Modal */}
      <Modal
        show={showDeleteAllModal}
        onHide={() => (deletingAll ? undefined : setShowDeleteAllModal(false))}
        centered
      >
        <Modal.Header closeButton={!deletingAll}>
          <Modal.Title>Xóa tất cả tin tức</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Alert variant="danger">
            <strong>Cảnh báo!</strong> Bạn có chắc chắn muốn xóa <strong>TẤT CẢ {totalElements} tin tức</strong>?
            <br />
            Hành động này <strong>KHÔNG THỂ HOÀN TÁC</strong> và sẽ xóa vĩnh viễn tất cả dữ liệu tin tức.
          </Alert>
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setShowDeleteAllModal(false)}
            disabled={deletingAll}
          >
            Hủy
          </Button>
          <Button variant="danger" onClick={confirmDeleteAll} disabled={deletingAll}>
            {deletingAll ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Đang xóa...
              </>
            ) : (
              `Xóa tất cả (${totalElements})`
            )}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

