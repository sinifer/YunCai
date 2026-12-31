namespace YunCai.Modules.Identity.Application
{
    /// <summary>邮件验证码发送结果；模拟通道会带回 DebugCode。</summary>
    public sealed record EmailSendOutcome(bool Success, string Message, string? DebugCode = null);

    /// <summary>邮件发送通道；验证码生成、有效期与限频由 EmailCodeService 统一负责。</summary>
    public interface IEmailSender
    {
        string Name { get; }

        Task<EmailSendOutcome> SendAsync(string email, string purpose, string code, CancellationToken cancellationToken = default);
    }
}
