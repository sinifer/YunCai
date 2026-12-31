using System.Net;
using System.Net.Mail;
using System.Text;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using YunCai.Modules.Identity.Application;

namespace YunCai.Modules.Identity.Infrastructure.Email
{
    /// <summary>通过 SMTP 发送邮箱验证码；使用 STARTTLS 提交端口。</summary>
    public sealed class SmtpEmailSender : IEmailSender
    {
        private readonly EmailOptions _options;
        private readonly ILogger<SmtpEmailSender> _logger;

        public SmtpEmailSender(IOptions<EmailOptions> options, ILogger<SmtpEmailSender> logger)
        {
            _options = options.Value;
            _logger = logger;
        }

        public string Name => "SMTP";

        public async Task<EmailSendOutcome> SendAsync(
            string email,
            string purpose,
            string code,
            CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(_options.Host) || string.IsNullOrWhiteSpace(_options.FromAddress))
            {
                return new EmailSendOutcome(false, "邮件服务未配置，请联系管理员。");
            }

            try
            {
                var action = purpose switch
                {
                    "register" => "注册账本账号",
                    "reset" => "找回账本账号密码",
                    "bind" => "绑定账本账号邮箱",
                    _ => "验证邮箱"
                };
                var minutes = Math.Max(1, _options.CodeExpireSeconds / 60);
                using var message = new MailMessage();
                message.From = new MailAddress(_options.FromAddress, _options.FromName, Encoding.UTF8);
                message.To.Add(email);
                message.Subject = "账本邮箱验证码";
                message.SubjectEncoding = Encoding.UTF8;
                message.BodyEncoding = Encoding.UTF8;
                message.IsBodyHtml = false;
                message.Body = $"您正在{action}，邮箱验证码为：{code}\n\n验证码 {minutes} 分钟内有效。如非本人操作，请忽略此邮件。";

                using var client = new SmtpClient(_options.Host, _options.Port)
                {
                    EnableSsl = _options.UseStartTls,
                    DeliveryMethod = SmtpDeliveryMethod.Network,
                    UseDefaultCredentials = false,
                    Credentials = new NetworkCredential(_options.Username, _options.Password),
                    Timeout = 15000
                };
                await client.SendMailAsync(message, cancellationToken);
                return new EmailSendOutcome(true, "验证码已发送至邮箱");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "发送邮箱验证码失败: {Email}, Purpose={Purpose}", email, purpose);
                return new EmailSendOutcome(false, "邮件发送失败，请稍后重试。");
            }
        }
    }
}
