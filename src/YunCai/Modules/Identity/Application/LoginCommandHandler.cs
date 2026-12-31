using System.Threading;
using System.Threading.Tasks;
using YunCai.Modules.Identity.Application;
using YunCai.Modules.Identity.Domain;
using YunCai.Modules.Identity.Infrastructure;
using MediatR;

namespace YunCai.Modules.Identity.Application
{
    public class LoginCommandHandler : IRequestHandler<LoginCommand, LoginResult?>
    {
        private readonly IUserRepository _userRepository;
        private readonly ITokenService _tokenService;
        private readonly ILoginAuditRecorder _loginAudit;

        public LoginCommandHandler(IUserRepository userRepository, ITokenService tokenService, ILoginAuditRecorder loginAudit)
        {
            _userRepository = userRepository;
            _tokenService = tokenService;
            _loginAudit = loginAudit;
        }

        public Task<LoginResult?> Handle(LoginCommand request, CancellationToken cancellationToken)
        {
            // 账号标识统一为邮箱（大小写不敏感）；不再支持手机号/用户名登录。
            var email = (request.Username ?? string.Empty).Trim().ToLowerInvariant();
            var user = email.Contains('@') ? _userRepository.FindByEmail(email) : null;
            if (user is null || user.PasswordHash is null || !PasswordHasher.Verify(request.Password, user.PasswordHash))
            {
                return Task.FromResult<LoginResult?>(null);
            }

            if (!user.IsActive)
            {
                throw new ArgumentException("账号已停用，请联系系统管理员。");
            }

            user.RecordLogin();
            _loginAudit.Record(user.Id);
            _userRepository.SaveChanges();

            var (token, expiresAt) = _tokenService.CreateToken(user);

            var result = new LoginResult
            {
                Token = token,
                ExpiresAt = expiresAt,
                User = UserDto.From(user)
            };

            return Task.FromResult<LoginResult?>(result);
        }
    }
}
