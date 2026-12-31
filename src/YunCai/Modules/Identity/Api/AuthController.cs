using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Threading;
using System.Threading.Tasks;
using YunCai.Modules.Identity.Application;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace YunCai.Modules.Identity.Api
{
    [ApiController]
    [Route("[controller]")]
    public class AuthController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly SmsCodeService _smsCodes;
        private readonly EmailCodeService _emailCodes;
        private readonly StepUpService _stepUp;
        private readonly RegisterGuardService _registerGuard;
        private readonly YunCai.Modules.Identity.Domain.IUserRepository _users;

        public AuthController(
            IMediator mediator,
            SmsCodeService smsCodes,
            EmailCodeService emailCodes,
            StepUpService stepUp,
            RegisterGuardService registerGuard,
            YunCai.Modules.Identity.Domain.IUserRepository users)
        {
            _mediator = mediator;
            _smsCodes = smsCodes;
            _emailCodes = emailCodes;
            _stepUp = stepUp;
            _registerGuard = registerGuard;
            _users = users;
        }

        /// <summary>
        /// 注册前验证 sinifer 账号登录密码；验证通过后前端才允许进入注册表单。
        /// </summary>
        [HttpPost("verify-register-password")]
        [AllowAnonymous]
        [EnableRateLimiting("register-verify")]
        public ActionResult VerifyRegisterPassword([FromBody] VerifyRegisterPasswordRequest request)
        {
            try
            {
                _registerGuard.ValidateOrThrow(request.Password);
                return Ok(new { valid = true });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>
        /// 发送手机登录验证码；本地开发为模拟发送，验证码通过 debugCode 回显。
        /// </summary>
        [HttpPost("sms-code")]
        [AllowAnonymous]
        [EnableRateLimiting("sms")]
        public async Task<ActionResult<SendSmsCodeResult>> SendSmsCode(
            [FromBody] SendSmsCodeRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                return Ok(await _smsCodes.SendAsync(
                    request.Phone,
                    HttpContext.Connection.RemoteIpAddress?.ToString(),
                    cancellationToken));
            }
            catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>
        /// 发送邮箱验证码：purpose=register（注册邮箱验证）/ reset（找回密码）。
        /// </summary>
        [HttpPost("email-code")]
        [AllowAnonymous]
        [EnableRateLimiting("email")]
        public async Task<ActionResult<SendEmailCodeResult>> SendEmailCode(
            [FromBody] SendEmailCodeRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                var email = EmailCodeService.NormalizeEmail(request.Email);
                var purpose = (request.Purpose ?? "register").Trim().ToLowerInvariant();
                if (purpose != "register" && purpose != "reset")
                {
                    throw new ArgumentException("验证码用途无效。");
                }

                var existing = _users.FindByEmail(email);
                if (purpose == "register" && existing is not null)
                {
                    throw new ArgumentException("该邮箱已注册。");
                }
                if (purpose == "reset" && existing is null)
                {
                    throw new ArgumentException("该邮箱尚未注册。");
                }

                return Ok(await _emailCodes.SendAsync(
                    email,
                    purpose,
                    HttpContext.Connection.RemoteIpAddress?.ToString(),
                    cancellationToken));
            }
            catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>已登录用户发送绑定邮箱验证码。</summary>
        [HttpPost("bind-email-code")]
        [Authorize]
        [EnableRateLimiting("email")]
        public async Task<ActionResult<SendEmailCodeResult>> SendBindEmailCode(
            [FromBody] BindEmailCodeRequest request,
            CancellationToken cancellationToken)
        {
            if (CurrentUserId is not { } id)
            {
                return Unauthorized();
            }

            try
            {
                var email = EmailCodeService.NormalizeEmail(request.Email);
                var existing = _users.FindByEmail(email);
                if (existing is not null && existing.Id != id)
                {
                    throw new ArgumentException("该邮箱已被其他账号使用。");
                }

                return Ok(await _emailCodes.SendAsync(
                    email,
                    "bind",
                    HttpContext.Connection.RemoteIpAddress?.ToString(),
                    cancellationToken));
            }
            catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>已登录用户绑定/更换邮箱；验证邮箱验证码后保存。</summary>
        [HttpPut("email")]
        [Authorize]
        [EnableRateLimiting("login")]
        public async Task<ActionResult<UserDto>> BindEmail(
            [FromBody] BindEmailRequest request,
            CancellationToken cancellationToken)
        {
            if (CurrentUserId is not { } id)
            {
                return Unauthorized();
            }

            try
            {
                return Ok(await _mediator.Send(
                    new BindEmailCommand
                    {
                        UserId = id,
                        Email = request.Email,
                        Code = request.Code
                    },
                    cancellationToken));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>
        /// 手机号 + 验证码登录；手机号首次登录自动创建账号。
        /// </summary>
        [HttpPost("login-by-phone")]
        [AllowAnonymous]
        [EnableRateLimiting("login")]
        public async Task<ActionResult<LoginResult>> LoginByPhone([FromBody] PhoneLoginCommand request)
        {
            try
            {
                return Ok(await _mediator.Send(request));
            }
            catch (ArgumentException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        /// <summary>
        /// 使用用户名/密码登录，成功后返回 JWT 令牌。
        /// </summary>
        [HttpPost("login")]
        [AllowAnonymous]
        [EnableRateLimiting("login")]
        public async Task<ActionResult<LoginResult>> Login([FromBody] LoginCommand request)
        {
            try
            {
                var result = await _mediator.Send(request);
                return result == null
                    ? Unauthorized(new { message = "邮箱或密码错误" })
                    : Ok(result);
            }
            catch (ArgumentException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        /// <summary>
        /// 手机号 + 密码自助注册，成功后直接返回 JWT 令牌并完成登录。
        /// </summary>
        [HttpPost("register")]
        [AllowAnonymous]
        [EnableRateLimiting("login")]
        public async Task<ActionResult<LoginResult>> Register(
            [FromBody] RegisterRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                return Ok(await _mediator.Send(
                    new RegisterCommand
                    {
                        Email = request.Email,
                        EmailCode = request.EmailCode,
                        Password = request.Password,
                        VerifyPassword = request.VerifyPassword
                    },
                    cancellationToken));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>已登录用户修改密码；成功后旧令牌全部失效，响应里带回新令牌。</summary>
        [HttpPost("change-password")]
        [Authorize]
        [EnableRateLimiting("login")]
        public async Task<ActionResult<LoginResult>> ChangePassword(
            [FromBody] ChangePasswordRequest request,
            CancellationToken cancellationToken)
        {
            if (CurrentUserId is not { } id)
            {
                return Unauthorized();
            }

            try
            {
                return Ok(await _mediator.Send(
                    new ChangePasswordCommand
                    {
                        UserId = id,
                        CurrentPassword = request.CurrentPassword,
                        NewPassword = request.NewPassword
                    },
                    cancellationToken));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>
        /// 高危操作二次确认：用当前密码或手机验证码换取 5 分钟有效的一次性令牌，
        /// 请求头 X-Step-Up-Token 携带。短信验证码走 /Auth/sms-code 发送。
        /// </summary>
        [HttpPost("step-up")]
        [Authorize]
        [EnableRateLimiting("login")]
        public ActionResult<StepUpResult> StepUp([FromBody] StepUpRequest request)
        {
            if (CurrentUserId is not { } id)
            {
                return Unauthorized();
            }

            try
            {
                return Ok(_stepUp.Issue(id, request.Password, request.SmsCode));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>忘记密码：手机验证码 + 新密码。短信验证码走 /Auth/sms-code 发送。</summary>
        [HttpPost("reset-password")]
        [AllowAnonymous]
        [EnableRateLimiting("login")]
        public async Task<IActionResult> ResetPassword(
            [FromBody] ResetPasswordRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                await _mediator.Send(
                    new ResetPasswordCommand
                    {
                        Email = request.Email,
                        Code = request.Code,
                        NewPassword = request.NewPassword
                    },
                    cancellationToken);
                return Ok(new { message = "密码已重置，请使用新密码登录。" });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>已登录用户修改昵称；响应带回换发的新令牌（displayName 是令牌 claim）。</summary>
        [HttpPut("display-name")]
        [Authorize]
        public async Task<ActionResult<LoginResult>> UpdateDisplayName(
            [FromBody] UpdateDisplayNameRequest request,
            CancellationToken cancellationToken)
        {
            if (CurrentUserId is not { } id)
            {
                return Unauthorized();
            }

            try
            {
                return Ok(await _mediator.Send(
                    new UpdateDisplayNameCommand { UserId = id, DisplayName = request.DisplayName },
                    cancellationToken));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>
        /// 返回当前登录用户信息，用于前端校验令牌有效性。
        /// </summary>
        [HttpGet("me")]
        [Authorize]
        public async Task<ActionResult<UserDto>> Me(CancellationToken cancellationToken)
        {
            if (CurrentUserId is not { } id)
            {
                return Unauthorized();
            }

            var user = await _mediator.Send(new GetUserQuery { UserId = id }, cancellationToken);
            return user is null ? Unauthorized() : Ok(user);
        }

        /// <summary>
        /// 手机号首次登录后设置密码；设置成功即完成引导，可直接用密码登录。
        /// </summary>
        [HttpPost("set-password")]
        [Authorize]
        [EnableRateLimiting("login")]
        public async Task<ActionResult<LoginResult>> SetPassword(
            [FromBody] SetPasswordRequest request,
            CancellationToken cancellationToken)
        {
            if (CurrentUserId is not { } id)
            {
                return Unauthorized();
            }

            try
            {
                return Ok(await _mediator.Send(
                    new SetPasswordCommand { UserId = id, Password = request.Password },
                    cancellationToken));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        private string? CurrentUserId =>
            User.FindFirstValue(JwtRegisteredClaimNames.Sub)
            ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
    }
}
