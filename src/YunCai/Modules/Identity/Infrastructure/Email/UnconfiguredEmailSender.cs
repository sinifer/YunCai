using YunCai.Modules.Identity.Application;

namespace YunCai.Modules.Identity.Infrastructure.Email
{
    /// <summary>邮件通道未配置时使用：明确拒绝发送，避免误以为验证码已发出。</summary>
    public sealed class UnconfiguredEmailSender : IEmailSender
    {
        public string Name => "Unconfigured";

        public Task<EmailSendOutcome> SendAsync(
            string email,
            string purpose,
            string code,
            CancellationToken cancellationToken = default)
            => Task.FromResult(new EmailSendOutcome(false, "邮件服务未配置，请联系管理员。"));
    }
}
