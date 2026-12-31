using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace YunCai.Modules.Identity.Application
{
    /// <summary>
    /// 邮箱验证码：6 位数字、限时有效、按邮箱+用途分桶限频。与短信验证码一样只存进程内存缓存，
    /// 应用重启后失效；校验成功后立即删除，避免重放。
    /// </summary>
    public sealed class EmailCodeService
    {
        private const string CodeKeyPrefix = "email:code:";
        private const string SendKeyPrefix = "email:send:";
        private const string FailKeyPrefix = "email:fail:";
        private const string DailyEmailPrefix = "email:daily:email:";
        private const string DailyIpPrefix = "email:daily:ip:";
        private const string DailyGlobalKey = "email:daily:global";
        private static readonly TimeSpan DailyWindow = TimeSpan.FromHours(24);
        private static readonly Regex EmailPattern = new(
            @"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$",
            RegexOptions.Compiled);

        private readonly IMemoryCache _cache;
        private readonly IEmailSender _sender;
        private readonly EmailOptions _options;

        public EmailCodeService(IMemoryCache cache, IEmailSender sender, IOptions<EmailOptions> options)
        {
            _cache = cache;
            _sender = sender;
            _options = options.Value;
        }

        /// <summary>规范化并校验邮箱（trim + 小写），非法时抛出 ArgumentException。</summary>
        public static string NormalizeEmail(string? email)
        {
            var value = (email ?? string.Empty).Trim().ToLowerInvariant();
            if (value.Length == 0 || value.Length > 100 || !EmailPattern.IsMatch(value))
            {
                throw new ArgumentException("邮箱格式不正确。");
            }

            return value;
        }

        public async Task<SendEmailCodeResult> SendAsync(
            string email,
            string purpose,
            string? clientIp = null,
            CancellationToken cancellationToken = default)
        {
            email = NormalizeEmail(email);
            purpose = (purpose ?? string.Empty).Trim().ToLowerInvariant();
            if (purpose != "register" && purpose != "reset" && purpose != "bind")
            {
                throw new ArgumentException("验证码用途无效。");
            }

            var bucket = purpose + ":" + email;
            var sendKey = SendKeyPrefix + bucket;
            if (_cache.TryGetValue(sendKey, out _))
            {
                throw new ArgumentException("验证码发送过于频繁，请稍后再试。");
            }

            if (_cache.TryGetValue(DailyEmailPrefix + bucket, out int emailSent) && emailSent >= _options.DailyEmailLimit)
            {
                throw new ArgumentException("今日验证码发送次数已达上限，请明天再试或联系管理员。");
            }
            if (!string.IsNullOrEmpty(clientIp)
                && _cache.TryGetValue(DailyIpPrefix + clientIp, out int ipSent) && ipSent >= _options.DailyIpLimit)
            {
                throw new ArgumentException("当前网络验证码请求过于频繁，请稍后再试。");
            }
            if (_options.DailyGlobalLimit > 0
                && _cache.TryGetValue(DailyGlobalKey, out int globalSent) && globalSent >= _options.DailyGlobalLimit)
            {
                throw new ArgumentException("系统繁忙，请稍后再试。");
            }

            var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
            var outcome = await _sender.SendAsync(email, purpose, code, cancellationToken);
            if (!outcome.Success)
            {
                throw new InvalidOperationException(outcome.Message);
            }

            _cache.Set(sendKey, true, TimeSpan.FromSeconds(_options.RetrySeconds));
            _cache.Set(CodeKeyPrefix + bucket, code, TimeSpan.FromSeconds(_options.CodeExpireSeconds));
            _cache.Remove(FailKeyPrefix + bucket);

            IncrementDaily(DailyEmailPrefix + bucket);
            if (!string.IsNullOrEmpty(clientIp))
            {
                IncrementDaily(DailyIpPrefix + clientIp);
            }
            if (_options.DailyGlobalLimit > 0)
            {
                IncrementDaily(DailyGlobalKey);
            }

            return new SendEmailCodeResult
            {
                Success = true,
                RetrySeconds = _options.RetrySeconds,
                Message = outcome.Message,
                DebugCode = outcome.DebugCode
            };
        }

        private int GetDaily(string key)
            => _cache.TryGetValue(key, out int count) ? count : 0;

        private void IncrementDaily(string key)
        {
            _cache.Set(key, GetDaily(key) + 1, DailyWindow);
        }

        /// <summary>校验邮箱验证码；成功后立即作废，失败累计达到上限也作废。</summary>
        public bool Verify(string email, string purpose, string code)
        {
            string normalized;
            try
            {
                normalized = NormalizeEmail(email);
            }
            catch (ArgumentException)
            {
                return false;
            }

            purpose = (purpose ?? string.Empty).Trim().ToLowerInvariant();
            code = (code ?? string.Empty).Trim();
            if (code.Length == 0)
            {
                return false;
            }

            var bucket = purpose + ":" + normalized;
            var key = CodeKeyPrefix + bucket;
            if (!_cache.TryGetValue(key, out string? saved) || string.IsNullOrEmpty(saved))
            {
                return false;
            }

            var matches = CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(saved),
                Encoding.UTF8.GetBytes(code));
            if (matches)
            {
                _cache.Remove(key);
                _cache.Remove(FailKeyPrefix + bucket);
                return true;
            }

            var failures = GetDaily(FailKeyPrefix + bucket) + 1;
            if (failures >= _options.MaxVerifyFailures)
            {
                _cache.Remove(key);
                _cache.Remove(FailKeyPrefix + bucket);
            }
            else
            {
                _cache.Set(FailKeyPrefix + bucket, failures, TimeSpan.FromSeconds(_options.CodeExpireSeconds));
            }

            return false;
        }
    }
}
