import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Activity,
  BookOpen,
  ChevronRight,
  ClipboardList,
  NotebookText,
  Package,
} from 'lucide-react'
import { roleNames, type Role, type Path } from '@/app/access'
import { Button } from '@/components/ui/button'
import { Heading, Note, SearchInput } from '@/components/common'

type Topic = [string, Path, string, ...[string, string][]]
function sensors(path: Path): Topic {
  return [
    'Đọc biểu đồ cảm biến',
    path,
    'Cảm biến',
    [
      'Chọn đúng vườn',
      'Chọn vườn ở góc trên bên phải và kiểm tra thời gian cập nhật ngay dưới tiêu đề biểu đồ.',
    ],
    [
      'Đổi chỉ số và thời gian',
      'Chọn nhiệt độ, độ ẩm không khí, độ ẩm đất hoặc ánh sáng. Chọn khoảng thời gian cần xem trong danh sách.',
    ],
    [
      'Đọc từng giá trị',
      'Rê chuột, chạm hoặc dùng phím mũi tên trên biểu đồ để xem giá trị và giờ đo. Bấm biểu tượng phóng to để nhìn rõ đường biến thiên.',
    ],
  ]
}
const topics: Record<Role, Topic[]> = {
  player: [
    [
      'Đổi nông sản bằng Cronks',
      '/market/rewards',
      'Đổi nông sản',
      [
        'Chọn nông sản',
        'Vào Đổi nông sản. Kiểm tra cấp độ yêu cầu, số điểm Cronks và số phần còn trong kho.',
      ],
      [
        'Xác nhận điểm nhận hàng',
        'Chọn Đổi quà, chọn số phần rồi điền tên, điện thoại và địa chỉ nhận. Trong bản thử, hệ thống chỉ tạo đơn mẫu.',
      ],
      [
        'Theo dõi đơn',
        'Mở Đơn đổi thưởng để xem trạng thái. Phản hồi đã nhận không thay thế xác nhận giao hàng của nông dân.',
      ],
    ],
    [
      'Xem tiến độ cây trong vườn',
      '/market',
      'Nông trại của tôi',
      ['Mở nông trại', 'Xem cấp độ và số cây đang trồng.'],
      ['Tìm lô liên kết', 'Đối chiếu mã lô và vườn thật.'],
      ['Đọc tiến độ', 'Xem giai đoạn, phần trăm và ngày thu hoạch dự kiến.'],
    ],
    [
      'Theo dõi đơn đổi thưởng',
      '/market/orders',
      'Đơn đổi thưởng',
      ['Tìm mã đơn', 'Xem bảng lịch sử đổi thưởng.'],
      ['Kiểm tra trạng thái', 'Chọn Xem đơn để theo dõi các bước. Bạn chỉ được hủy khi chờ duyệt.'],
      ['Nhận hàng', 'Kiểm tra mã đơn và số lượng trước khi gửi phản hồi.'],
    ],
    sensors('/market/sensors'),
    [
      'Mua bán nông sản ảo',
      '/market/listings',
      'Chợ nông sản',
      [
        'Chọn người bán',
        'Chọn người bán trên thẻ nông sản, thêm vào giỏ rồi kiểm tra số lượng và tổng điểm trước khi thanh toán.',
      ],
      [
        'Đề nghị giá',
        'Gửi một mức giá khác hoặc mở Đề nghị để phản hồi. Đề nghị đang chờ có thể rút lại.',
      ],
      [
        'Đăng bán',
        'Chọn nông sản từ kho ảo. Vào Tin của tôi để gỡ tin và nhận lại phần chưa bán. Mở Giao dịch để xem lịch sử.',
      ],
    ],
  ],
  farmer: [
    sensors('/dashboard/sensors'),
    [
      'Xuất dữ liệu cảm biến',
      '/dashboard/sensors',
      'Cảm biến',
      ['Chọn vườn', 'Chỉ xuất dữ liệu được phân công.'],
      ['Chọn phạm vi', 'Đặt chỉ số và thời gian.'],
      [
        'Lưu tệp',
        'Bấm Xuất báo cáo, chọn CSV hoặc JSON rồi tải tệp. Thời gian trong tệp theo UTC.',
      ],
    ],
    [
      'Kiểm tra lịch thu hoạch',
      '/admin/physical-plots',
      'Khu trồng',
      ['Chọn lô', 'Đối chiếu vườn và mã lô.'],
      ['Xem ngày', 'Kiểm tra ngày thu hoạch dự kiến.'],
      ['Kiểm tra thiết bị', 'Mở ảnh ô thật hoặc xem cảm biến.'],
    ],
    [
      'Cập nhật tồn kho',
      '/admin/products',
      'Kho nông sản',
      ['Chọn nông sản', 'Chọn Cập nhật tồn kho trên thẻ phù hợp.'],
      ['Nhập phiếu', 'Đối chiếu lô, số phần, ngày thu hoạch và hạn dùng.'],
      ['Lưu thông tin', 'Kiểm tra phiếu mẫu vừa thêm bên dưới thẻ.'],
    ],
    [
      'Đóng gói và bàn giao đơn',
      '/admin/redemptions',
      'Đơn đổi thưởng',
      ['Tìm mã đơn', 'Chọn đơn đã xác nhận.'],
      ['Đóng gói', 'Kiểm tra hàng và điểm nhận rồi bắt đầu đóng gói.'],
      ['Bàn giao', 'Chọn Giao hàng và nhập mã vận đơn. Chỉ xác nhận giao khi đã hoàn tất.'],
    ],
  ],
  admin: [
    [
      'Duyệt yêu cầu đổi thưởng',
      '/admin/redemptions',
      'Đơn đổi thưởng',
      [
        'Kiểm tra yêu cầu',
        'Vào Đơn đổi thưởng và chọn đơn Chờ duyệt. Đối chiếu người chơi, cấp độ và số điểm đã giữ.',
      ],
      [
        'Xác nhận tồn kho',
        'So khớp sản phẩm, khối lượng, lô hàng và điểm nhận. Xác nhận kho đã giữ đủ số phần cho đơn.',
      ],
      [
        'Gửi quyết định',
        'Chọn Duyệt đơn để chuyển cho nông dân đóng gói. Nếu từ chối, ghi rõ lý do để người chơi biết cách xử lý.',
      ],
    ],
    [
      'Quản lý người dùng',
      '/admin/users',
      'Người dùng',
      ['Tìm tài khoản', 'Đối chiếu email và trạng thái.'],
      ['Xem chi tiết', 'Kiểm tra vai trò và vườn phân công.'],
      ['Thêm người dùng', 'Kiểm tra vai trò rồi xác nhận. Trong bản thử, tài khoản mới chỉ là dòng mẫu.'],
    ],
    [
      'Xem báo cáo hoạt động',
      '/admin/reports',
      'Báo cáo',
      ['Chọn chỉ số', 'Chọn một trong bốn thẻ thống kê.'],
      ['Đọc biểu đồ', 'Chọn khoảng thời gian và di chuyển trên đường biểu diễn.'],
      ['Xuất dữ liệu', 'Tải tệp CSV bằng nút Xuất báo cáo.'],
    ],
    [
      'Cấu hình hạn mức',
      '/admin/rewards',
      'Luật đổi thưởng',
      ['Tìm luật', 'Chọn nông sản và kiểm tra luật đang hoạt động.'],
      ['Điều chỉnh', 'Đặt số phần mỗi đơn, số lần mỗi tháng, cấp và điểm yêu cầu.'],
      ['Kiểm tra', 'Xem thay đổi trước khi lưu và đối chiếu trong Nhật ký. Bản thử chỉ áp dụng trong thẻ hiện tại.'],
    ],
    [
      'Theo dõi cảm biến',
      '/dashboard/sensors',
      'Cảm biến',
      ...(sensors('/dashboard/sensors').slice(3) as [string, string][]),
    ],
  ],
}
export function Help({ role }: { role: Role }) {
  const [params, setParams] = useSearchParams()
  const [query, search] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  const list = topics[role].filter((t) =>
    [t[0], ...t.slice(2)]
      .flat()
      .join(' ')
      .toLocaleLowerCase('vi')
      .includes(query.toLocaleLowerCase('vi').trim()),
  )
  const current = topics[role][Number(params.get('topic'))]
  const article = list.includes(current) ? current : list[0]
  const next = list[(list.indexOf(article) + 1) % list.length]
  const icons = [BookOpen, NotebookText, Package, Activity, ClipboardList]
  function go(t: Topic) {
    setParams({ topic: String(topics[role].indexOf(t)) })
    title.current?.focus()
  }
  const tips = {
    player: ['Đơn bị từ chối thì sao?', 'Kiểm tra lý do và lịch sử điểm.'],
    farmer: ['Dữ liệu đã cũ?', 'Kiểm tra kết nối của thiết bị.'],
    admin: ['Khi nào cần từ chối?', 'Khi đơn không đủ điều kiện.'],
  }
  return (
    <>
      <Heading
        title="Hướng dẫn sử dụng"
        sub={'Dành cho ' + (role === 'admin' ? 'quản trị viên' : roleNames[role].toLowerCase())}
      >
        <SearchInput value={query} onChange={search} placeholder="Tìm theo chủ đề hoặc thao tác" />
      </Heading>
      {article ? (
        <div className="help-layout">
          <aside>
            <div className="panel">
              <h2>Chủ đề</h2>
              {list.map((t) => {
                const Icon = icons[topics[role].indexOf(t)]
                return (
                  <button key={t[0]} aria-pressed={article === t} onClick={() => go(t)}>
                    <Icon />
                    {t[0]}
                    {article === t && <ChevronRight className="ml-auto" />}
                  </button>
                )
              })}
            </div>
            <Note title={tips[role][0]}>{tips[role][1]}</Note>
          </aside>
          <article className="panel">
            <h2 ref={title} tabIndex={-1}>
              {article[0]}
            </h2>
            {(article.slice(3) as [string, string][]).map(([heading, text], i) => (
              <div key={heading} className="step">
                <span className="avatar">{i + 1}</span>
                <div>
                  <h3>{heading}</h3>
                  <p>{text}</p>
                </div>
              </div>
            ))}
            <footer className="between">
              <Button asChild>
                <Link to={article[1]}>Mở {article[2]}</Link>
              </Button>
              {list.length > 1 && (
                <button className="text-right text-link" onClick={() => go(next)}>
                  <small>Bài tiếp theo</small>
                  {next[0]}
                </button>
              )}
            </footer>
          </article>
        </div>
      ) : (
        <section className="panel notice">
          <p>Không tìm thấy chủ đề phù hợp.</p>
          <Button onClick={() => search('')}>Xóa tìm kiếm</Button>
        </section>
      )}
    </>
  )
}
