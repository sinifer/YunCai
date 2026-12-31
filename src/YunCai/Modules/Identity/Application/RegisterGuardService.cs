using Microsoft.Extensions.Configuration;
using YunCai.Modules.Identity.Domain;
using YunCai.Modules.Identity.Infrastructure;

namespace YunCai.Modules.Identity.Application
{
    /// <summary>
    /// 注册/首次自动建号门禁：必须校验指定账号（默认 sinifer）的登录密码，
    /// 防止他人绕过前端验证直接调用注册接口创建账号。
    /// </summary>
    public sealed class RegisterGuardService
    {
        private readonly IUserRepository _users;
        private readonly string _verifyUsername;

        public RegisterGuardService(IUserRepository users, IConfiguration configuration)
        {
            _users = users;
            _verifyUsername = (configuration["YunCai:RegisterVerifyUsername"] ?? "sinifer").Trim();
        }

        public bool VerifyPassword(string? password)
        {
            if (string.IsNullOrWhiteSpace(_verifyUsername) || string.IsNullOrEmpty(password) || password.Length > 128)
            {
                return false;
            }

            User? verifyUser = _users.GetAll(_verifyUsername)
                .FirstOrDefault(u =>
                    string.Equals(u.Username, _verifyUsername, StringComparison.OrdinalIgnoreCase)
                    || string.Equals(u.DisplayName, _verifyUsername, StringComparison.OrdinalIgnoreCase));

            if (verifyUser is null
                || !verifyUser.IsActive
                || string.IsNullOrEmpty(verifyUser.PasswordHash))
            {
                return false;
            }

            try
            {
                return PasswordHasher.Verify(password, verifyUser.PasswordHash);
            }
            catch
            {
                return false;
            }
        }

        public void ValidateOrThrow(string? password)
        {
            if (string.IsNullOrWhiteSpace(_verifyUsername))
            {
                throw new ArgumentException("注册验证账号未配置。");
            }

            if (string.IsNullOrEmpty(password))
            {
                throw new ArgumentException("请输入注册验证密码。");
            }

            if (!VerifyPassword(password))
            {
                throw new ArgumentException("验证密码不正确。");
            }
        }
    }
}
