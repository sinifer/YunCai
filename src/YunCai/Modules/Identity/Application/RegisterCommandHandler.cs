using System.Threading;
using System.Threading.Tasks;
using MediatR;
using Microsoft.EntityFrameworkCore;
using YunCai.Modules.Identity.Domain;
using YunCai.Modules.Identity.Infrastructure;

namespace YunCai.Modules.Identity.Application
{
    /// <summary>
    /// 邮箱 + 邮箱验证码 + 密码自助注册：用户名即邮箱，邮箱验证通过后创建账号并直接签发令牌。
    /// </summary>
    public class RegisterCommand : IRequest<LoginResult>
    {
        public string Email { get; init; } = string.Empty;

        public string EmailCode { get; init; } = string.Empty;

        public string Password { get; init; } = string.Empty;

        public string? VerifyPassword { get; init; }
    }

    public class RegisterCommandHandler : IRequestHandler<RegisterCommand, LoginResult>
    {
        private readonly IUserRepository _userRepository;
        private readonly ITokenService _tokenService;
        private readonly ILoginAuditRecorder _loginAudit;
        private readonly RegisterGuardService _registerGuard;
        private readonly EmailCodeService _emailCodes;

        public RegisterCommandHandler(
            IUserRepository userRepository,
            ITokenService tokenService,
            ILoginAuditRecorder loginAudit,
            RegisterGuardService registerGuard,
            EmailCodeService emailCodes)
        {
            _userRepository = userRepository;
            _tokenService = tokenService;
            _loginAudit = loginAudit;
            _registerGuard = registerGuard;
            _emailCodes = emailCodes;
        }

        public Task<LoginResult> Handle(RegisterCommand request, CancellationToken cancellationToken)
        {
            _registerGuard.ValidateOrThrow(request.VerifyPassword);

            var email = EmailCodeService.NormalizeEmail(request.Email);
            var password = PasswordPolicy.Validate(request.Password);
            if (!_emailCodes.Verify(email, "register", request.EmailCode))
            {
                throw new ArgumentException("邮箱验证码无效或已过期。");
            }

            if (_userRepository.FindByEmail(email) is not null
                || _userRepository.FindByUsername(email) is not null)
            {
                throw new ArgumentException("该邮箱已注册。");
            }

            var localPart = email[..email.IndexOf('@')];
            if (localPart.Length == 0)
            {
                localPart = "用户";
            }
            if (localPart.Length > 30)
            {
                localPart = localPart[..30];
            }

            var user = new User
            {
                Id = Guid.CreateVersion7().ToString("N"),
                Username = email,
                DisplayName = localPart,
                Email = email,
                EmailVerifiedAt = DateTime.UtcNow,
                Phone = null
            };
            user.SetPassword(PasswordHasher.Hash(password));
            user.RecordLogin();
            _loginAudit.Record(user.Id);
            _userRepository.Add(user);

            try
            {
                _userRepository.SaveChanges();
            }
            catch (DbUpdateException)
            {
                // 并发注册同一邮箱：唯一索引兜底，转成可读的业务提示。
                throw new ArgumentException("该邮箱已注册。");
            }

            var (token, expiresAt) = _tokenService.CreateToken(user);
            return Task.FromResult(new LoginResult
            {
                Token = token,
                ExpiresAt = expiresAt,
                User = UserDto.From(user)
            });
        }
    }
}
