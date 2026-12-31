using YunCai.Modules.Identity.Application;

namespace YunCai.Modules.Identity.Infrastructure.Email
{
    /// <summary>本地开发模拟邮件通道：不真正发信，验证码通过响应 debugCode 回显。</summary>
    public sealed class MockEmailSender : IEmailSender
    {
        public string Name => "Mock";

        public Task<EmailSendOutcome> SendAsync(
            string email,
            string purpose,
            string code,
            CancellationToken cancellationToken = default)
            => Task.FromResult(new EmailSendOutcome(true, "验证码已发送至邮箱", code));
    }
}
