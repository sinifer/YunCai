namespace YunCai.Modules.Identity.Application
{
    /// <summary>邮箱验证码与 SMTP 配置，对应配置节 "YunCai:Email"。</summary>
    public class EmailOptions
    {
        /// <summary>邮件通道："Smtp"（真实 SMTP）、"Mock"（仅开发环境回显验证码）；留空=未配置。</summary>
        public string Provider { get; set; } = string.Empty;

        public string Host { get; set; } = string.Empty;

        public int Port { get; set; } = 587;

        /// <summary>是否启用 STARTTLS（587/2525 等提交端口一般为 true；纯 SSL 465 不走此通道）。</summary>
        public bool UseStartTls { get; set; } = true;

        public string Username { get; set; } = string.Empty;

        public string Password { get; set; } = string.Empty;

        public string FromAddress { get; set; } = "noreply@imsg.nl";

        public string FromName { get; set; } = "账本";

        public int CodeExpireSeconds { get; set; } = 300;

        public int RetrySeconds { get; set; } = 60;

        public int DailyEmailLimit { get; set; } = 10;

        public int DailyIpLimit { get; set; } = 30;

        public int MaxVerifyFailures { get; set; } = 5;

        public int DailyGlobalLimit { get; set; } = 500;
    }
}
