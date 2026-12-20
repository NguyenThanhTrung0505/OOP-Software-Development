import { EMAIL_USER } from "../constant/app.constant.js";
import transporter from "../helpers/mail.helper.js";

export const sendVerificationEmail = async (email, otp) => {
    await transporter.sendMail({
        from: `"Cronks" <${EMAIL_USER}>`,
        to: email,
        subject: "Xác thực tài khoản Cronks",
        text: `Mã OTP xác thực của bạn là: ${otp}. Mã có hiệu lực trong 5 phút.`,
        html: `
            <div style="font-family: Arial; max-width: 500px; margin: auto;">
                <h2>Xác thực tài khoản Cronks</h2>
                <p>Cảm ơn bạn đã đăng ký tài khoản.</p>
                <p>Mã OTP xác thực email của bạn:</p>
                <h1 style="letter-spacing: 8px; color: #2563eb;">
                    ${otp}
                </h1>
                <p>Mã có hiệu lực trong <b>5 phút</b>.</p>
                <p>Nếu bạn không thực hiện đăng ký, hãy bỏ qua email này.</p>
            </div>
        `,
    });
};

export const sendPasswordResetEmail = async (email, otp) => {
    await transporter.sendMail({
        from: `"Cronks" <${EMAIL_USER}>`,
        to: email,
        subject: "[Cronks] Mã OTP đặt lại mật khẩu",
        text: `Mã OTP đặt lại mật khẩu của bạn là: ${otp}. Mã có hiệu lực trong 5 phút.`,
        html: `
            <div style="font-family: Arial; max-width: 500px; margin: auto;">
                <h2>Bạn vừa yêu cầu đặt lại mật khẩu tài khoản Cronks.</h2>
                <p>Mã OTP của bạn là:</p>
                <h1 style="letter-spacing: 8px; color: #2563eb;">
                    ${otp}
                </h1>
                <p>Mã có hiệu lực trong <b>5 phút</b>.</p>
                <p>Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.</p>
            </div>
        `,
    });
};
